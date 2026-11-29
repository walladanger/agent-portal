import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { invertHex } from '@/lib/backgrounds/color-math';
import { gradientDrift, gradientLayers } from '@/lib/backgrounds/gradient-presets';
import type { BackgroundSettings } from '@/lib/backgrounds/settings';

/**
 * Cheap still backdrop: a deep base with a soft mid wash and a tighter highlight
 * fading in from a corner or the bottom edge. No Skia.
 *
 * Subtle motion (`animate`): the glow layers are rendered once, slightly oversized, and
 * Reanimated moves them a few percent and crossfades to a pre-rendered hue-shifted copy
 * on the UI thread. No React re-render or LinearGradient prop change happens per frame.
 */
export function GradientLayer({ settings, animate = false }: { settings: BackgroundSettings; animate?: boolean }) {
  const inverted: BackgroundSettings = settings.invert
    ? { ...settings, colorA: invertHex(settings.colorA, settings.invert), colorB: invertHex(settings.colorB, settings.invert), colorBack: invertHex(settings.colorBack, settings.invert) }
    : settings;
  const layers = gradientLayers(inverted);
  const drift = gradientDrift(inverted);
  const moving = animate && settings.motion;
  const alt = moving ? gradientLayers({ ...inverted, colorA: drift.altHighlight }) : undefined;

  const t = useSharedValue(0);
  const w = useSharedValue(0);
  const h = useSharedValue(0);
  const shift = useSharedValue(drift.shift);
  const fade = useSharedValue(drift.crossfade);

  useEffect(() => {
    shift.value = drift.shift;
    fade.value = drift.crossfade;
  }, [drift.shift, drift.crossfade, shift, fade]);

  useEffect(() => {
    if (!moving) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: drift.periodMs, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [moving, drift.periodMs, t]);

  const moveStyle = useAnimatedStyle(() => {
    // A slow figure-eight-ish drift: x follows t, y lags on a half-sine.
    const p = t.value;
    const x = (p - 0.5) * 2 * shift.value * w.value;
    const y = Math.sin(p * Math.PI) * shift.value * h.value * 0.6 - shift.value * h.value * 0.3;
    return { transform: [{ translateX: x }, { translateY: y }] };
  });
  const fadeStyle = useAnimatedStyle(() => ({ opacity: t.value * fade.value }));

  const onLayout = (e: LayoutChangeEvent) => {
    w.value = e.nativeEvent.layout.width;
    h.value = e.nativeEvent.layout.height;
  };

  return (
    <View testID="gradient-layer" onLayout={onLayout} style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: layers.base, opacity: settings.opacity }]}>
      <LinearGradient colors={layers.wash.colors} locations={layers.wash.locations} start={layers.wash.start} end={layers.wash.end} style={StyleSheet.absoluteFill} />
      {moving ? (
        <Animated.View testID="gradient-glow-drift" style={[styles.oversized, moveStyle]}>
          <LinearGradient colors={layers.glow.colors} locations={layers.glow.locations} start={layers.glow.start} end={layers.glow.end} style={StyleSheet.absoluteFill} />
          {alt ? (
            <Animated.View style={[StyleSheet.absoluteFill, fadeStyle]}>
              <LinearGradient colors={alt.glow.colors} locations={alt.glow.locations} start={alt.glow.start} end={alt.glow.end} style={StyleSheet.absoluteFill} />
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : (
        <LinearGradient colors={layers.glow.colors} locations={layers.glow.locations} start={layers.glow.start} end={layers.glow.end} style={StyleSheet.absoluteFill} />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: layers.veil }]} />
    </View>
  );
}

// Oversized by 10% each side so a drift of up to ~8% never reveals an edge.
const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  oversized: { position: 'absolute', top: '-10%', left: '-10%', width: '120%', height: '120%' },
});
