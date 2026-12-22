import type { RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

import { useOptionalBackground } from '@/providers/background-context';

/** Height of the blur strips for an edge at the supplied strength (0-100). */
export function blurRampHeight(edge: 'top' | 'bottom', amount: number) {
  return edge === 'bottom'
    ? 190 + Math.round(Math.max(0, amount) * 1.05)
    : 130 + Math.round(Math.max(0, amount) * 0.75);
}

/** Whether native edge blur can render on this platform/API level. */
export function canRenderEdgeBlur() {
  return Platform.OS !== 'android' || Number(Platform.Version) >= 31;
}

/** Stacked blur strips that ramp in strength toward one screen edge: faint where
 *  the transcript enters, strongest at the chrome so scrolling text dissolves
 *  instead of being sliced by a hard border. The strength is driven by the
 *  Appearance "Edge blur" setting (0 = off); the skin's blur switch no longer
 *  gates it.
 *
 *  Each strip overlaps its neighbour slightly and the intensity follows a
 *  smooth curve, so there are no band seams. On Android 12+ the strips need a
 *  `BlurTargetView` ref (`blurTarget`) or expo-blur's Dimezis renderer falls
 *  back to a flat tint. */
export function BlurRamp({ edge, height, strips = 12, testID, blurTarget, wash = false }: {
  edge: 'top' | 'bottom';
  height?: number;
  strips?: number;
  testID?: string;
  blurTarget?: RefObject<View | null>;
  /** Render a dark wash over the ramp (the chat screen layers its own full-edge wash). */
  wash?: boolean;
}) {
  const bg = useOptionalBackground();
  const amount = bg ? (bg.appearance.edgeBlurMuted ? 0 : bg.appearance.edgeBlur) : 60;
  if (amount <= 0) return null;
  // Android needs 12+ for expo-blur's dimezis renderer.
  if (!canRenderEdgeBlur()) return null;

  const max = Math.max(2, Math.round(amount * 0.95));
  const rampHeight = height ?? blurRampHeight(edge, amount);
  const stripHeight = Math.ceil(rampHeight / strips);
  // Small overlap keeps neighbouring strips from leaving a visible seam where
  // their edges meet.
  const overlap = 2;
  const androidBlurProps = Platform.OS === 'android'
    ? { blurMethod: 'dimezisBlurView' as const, blurTarget }
    : {};
  return (
    <View pointerEvents="none" testID={testID} style={[styles.wrap, edge === 'top' ? styles.top : styles.bottom, { height: rampHeight }]}>
      {Array.from({ length: strips }, (_, index) => {
        // index 0 is the outermost strip at the screen edge; ease each step
        // toward the transcript off so the ramp reads as one soft fade.
        const step = edge === 'top' ? index : strips - 1 - index;
        const intensity = Math.max(1, Math.round(max * (1 - step / strips) ** 1.6));
        return (
          <BlurView
            key={index}
            intensity={intensity}
            tint="dark"
            {...androidBlurProps}
            style={[
              StyleSheet.absoluteFill,
              { top: index * stripHeight, height: stripHeight + overlap },
            ]}
          />
        );
      })}
      {wash ? (
        <LinearGradient
          pointerEvents="none"
          colors={edge === 'bottom'
            ? ['rgba(0,0,0,0)', 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0.48)', 'rgba(0,0,0,0.84)', 'rgba(0,0,0,0.95)']
            : ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.03)', 'rgba(0,0,0,0)']}
          locations={[0, 0.28, 0.56, 0.82, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
