import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { invertHex } from '@/lib/backgrounds/color-math';
import { gradientLayers } from '@/lib/backgrounds/gradient-presets';
import type { BackgroundSettings } from '@/lib/backgrounds/settings';

/**
 * Cheap still backdrop: a deep base with a soft mid wash and a tighter highlight
 * fading in from a corner or the bottom edge. No Skia, no animation.
 */
export function GradientLayer({ settings }: { settings: BackgroundSettings }) {
  const inverted: BackgroundSettings = settings.invert
    ? { ...settings, colorA: invertHex(settings.colorA, settings.invert), colorB: invertHex(settings.colorB, settings.invert), colorBack: invertHex(settings.colorBack, settings.invert) }
    : settings;
  const layers = gradientLayers(inverted);
  return (
    <View testID="gradient-layer" style={[StyleSheet.absoluteFill, { backgroundColor: layers.base, opacity: settings.opacity }]}>
      <LinearGradient colors={layers.wash.colors} locations={layers.wash.locations} start={layers.wash.start} end={layers.wash.end} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={layers.glow.colors} locations={layers.glow.locations} start={layers.glow.start} end={layers.glow.end} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: layers.veil }]} />
    </View>
  );
}
