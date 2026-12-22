/* eslint-disable react-hooks/immutability -- Reanimated shared values are intentionally mutated from gesture worklets and open-time resets, which the React Compiler rule cannot model. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

// A downward drag past this fraction of the sheet height (or past the minimum
// distance) commits the dismissal. A fast fling also dismisses regardless of
// distance.
const DISMISS_DISTANCE_FRACTION = 0.3;
const MIN_DISMISS_DISTANCE = 72;
const DISMISS_VELOCITY = 900;
const DISMISS_DURATION = 180;
// An upward drag past this fraction of the available expansion (or a fast
// fling) snaps the sheet to its expanded height. From there one downward drag
// collapses it back to the half-height resting point; a second downward drag
// dismisses it.
const EXPAND_DISTANCE_FRACTION = 0.15;
const MIN_EXPAND_DISTANCE = 24;
const EXPAND_VELOCITY = 550;
const COLLAPSE_DISTANCE_FRACTION = 0.12;
const MIN_COLLAPSE_DISTANCE = 32;
const COLLAPSE_VELOCITY = 550;
const HEIGHT_SNAP_DURATION = 220;

/**
 * Shared swipe behavior for bottom-sheet overlays.
 *
 * Owns the pan gesture, the Reanimated drag/height values, the measured sheet
 * height, and the backdrop fade, so every bottom sheet (`OverlaySheet` and the
 * transparent `Modal` sheets) dismisses on the same downward header drag with
 * the same thresholds. `enabled` mirrors the sheet's dismissible flag.
 *
 * When `expandedHeight` is supplied the sheet also has a second snap point:
 * swiping up expands it from its resting height to `expandedHeight` (the top of
 * the screen), swiping down from there returns it to the resting height, and a
 * second downward swipe dismisses it.
 */
export function useSwipeDismiss({ visible, enabled, onDismiss, expandedHeight }: {
  visible: boolean;
  enabled: boolean;
  onDismiss: () => void;
  /** Maximum height the sheet may grow to when swiped up (near the top of the screen). */
  expandedHeight?: number;
}) {
  const [sheetHeight, setSheetHeight] = useState(0);
  // Keep translateY and dismissing first: the swipe-dismiss test harness maps
  // the first numeric and first boolean shared values to these slots.
  const translateY = useSharedValue(0);
  const dismissing = useSharedValue(false);
  const expanded = useSharedValue(false);
  const animatedHeight = useSharedValue(0);
  const animatingHeight = useSharedValue(false);
  const interacting = useSharedValue(false);
  const wasVisible = useRef(false);
  const expandable = Boolean(expandedHeight);

  // Reset the drag/expansion state when the sheet opens, so a previous swipe
  // never leaves it rendered off-screen or expanded when it reopens. This must
  // NOT run on close: on iOS the native `Modal` keeps its children mounted
  // through the dismissal animation, so resetting on close would snap the
  // dragged-off sheet back on-screen mid-dismiss (a ghost). `OverlaySheet`
  // unmounts immediately, so the open-time reset covers it too.
  useLayoutEffect(() => {
    if (visible && !wasVisible.current) {
      translateY.value = 0;
      dismissing.value = false;
      expanded.value = false;
      animatingHeight.value = false;
      interacting.value = false;
      animatedHeight.value = 0;
    }
    wasVisible.current = visible;
  }, [animatingHeight, animatedHeight, dismissing, expanded, interacting, translateY, visible]);

  const handleSheetLayout = useCallback((event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.height;
    if (!expandable) {
      setSheetHeight(measured);
      return;
    }
    if (dismissing.value || interacting.value) return;
    // The first layout establishes the resting height. Later content-driven
    // layout changes may grow/shrink that resting height, but layout events
    // produced by our own animated height must never feed back into it.
    if (animatedHeight.value === 0) {
      animatedHeight.value = measured;
      setSheetHeight(measured);
      return;
    }
    if (!expanded.value && !animatingHeight.value && Math.abs(measured - sheetHeight) > 0.5) {
      animatedHeight.value = measured;
      setSheetHeight(measured);
    }
  }, [animatedHeight, animatingHeight, dismissing, expanded, expandable, interacting, sheetHeight]);

  const canExpand = Boolean(expandedHeight && expandedHeight > sheetHeight + 1);
  const maxHeight = canExpand && expandedHeight ? expandedHeight : sheetHeight;

  const pan = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetY([-10, 10])
    .onBegin(() => {
      interacting.value = true;
      animatingHeight.value = false;
    })
    .onUpdate((event) => {
      if (dismissing.value) {
        return;
      }
      const translationY = event.translationY;
      if (expanded.value && canExpand) {
        // Full height: drag downward shrinks the sheet back toward its resting
        // height. Upward drag is clamped at the top of the screen.
        translateY.value = 0;
        animatedHeight.value = Math.max(sheetHeight, Math.min(maxHeight, maxHeight - Math.max(0, translationY)));
        return;
      }
      if (canExpand && translationY < 0) {
        // Resting height: drag upward grows the sheet instead of moving it.
        translateY.value = 0;
        animatedHeight.value = Math.max(sheetHeight, Math.min(maxHeight, sheetHeight - translationY));
        return;
      }
      if (canExpand) {
        animatedHeight.value = sheetHeight;
      }
      translateY.value = Math.max(0, translationY);
    })
    .onFinalize(() => {
      interacting.value = false;
    })
    .onEnd((event) => {
      if (dismissing.value) {
        return;
      }
      const distance = Math.max(sheetHeight * DISMISS_DISTANCE_FRACTION, MIN_DISMISS_DISTANCE);
      if (expanded.value && canExpand) {
        const collapseDistance = Math.max((maxHeight - sheetHeight) * COLLAPSE_DISTANCE_FRACTION, MIN_COLLAPSE_DISTANCE);
        if (event.translationY > collapseDistance || event.velocityY > COLLAPSE_VELOCITY) {
          expanded.value = false;
          animatingHeight.value = true;
          animatedHeight.value = withTiming(sheetHeight, { duration: HEIGHT_SNAP_DURATION }, (finished) => {
            if (finished) animatingHeight.value = false;
          });
          translateY.value = 0;
        } else {
          animatingHeight.value = true;
          animatedHeight.value = withTiming(maxHeight, { duration: HEIGHT_SNAP_DURATION }, (finished) => {
            if (finished) animatingHeight.value = false;
          });
        }
        return;
      }
      if (canExpand && (event.translationY < 0 || animatedHeight.value > sheetHeight + 0.5)) {
        const range = maxHeight - sheetHeight;
        const expandedDistance = animatedHeight.value - sheetHeight;
        if (expandedDistance > Math.max(range * EXPAND_DISTANCE_FRACTION, MIN_EXPAND_DISTANCE) || event.velocityY < -EXPAND_VELOCITY) {
          expanded.value = true;
          animatingHeight.value = true;
          animatedHeight.value = withTiming(maxHeight, { duration: HEIGHT_SNAP_DURATION }, (finished) => {
            if (finished) animatingHeight.value = false;
          });
        } else {
          animatingHeight.value = true;
          animatedHeight.value = withTiming(sheetHeight, { duration: HEIGHT_SNAP_DURATION }, (finished) => {
            if (finished) animatingHeight.value = false;
          });
        }
        translateY.value = 0;
        return;
      }
      if (canExpand) {
        animatedHeight.value = sheetHeight;
      }
      if (translateY.value > distance || event.velocityY > DISMISS_VELOCITY) {
        dismissing.value = true;
        translateY.value = withTiming(sheetHeight + 120, { duration: DISMISS_DURATION }, (finished) => {
          if (finished) {
            runOnJS(onDismiss)();
          }
        });
      } else {
        translateY.value = withSpring(0, { damping: 22, stiffness: 240 });
      }
    });

  const sheetStyle = useAnimatedStyle(() => {
    const transform = [{ translateY: translateY.value }];
    if (!expandable || animatedHeight.value <= 0) {
      return { transform };
    }
    return {
      transform,
      height: animatedHeight.value,
      maxHeight: animatedHeight.value,
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: sheetHeight > 0 ? Math.max(0.4, 1 - (translateY.value / (sheetHeight + 1)) * 0.6) : 1,
  }));

  return { pan, sheetStyle, backdropStyle, handleSheetLayout };
}
