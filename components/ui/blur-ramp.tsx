import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';

import { useOptionalBackground } from '@/providers/background-context';

/** Stacked blur strips that ramp in strength toward one screen edge: faint where
 *  the transcript enters, strongest at the chrome so scrolling text dissolves
 *  instead of being sliced by a hard border. The strength is driven by the
 *  Appearance "Edge blur" setting (0 = off); the skin's blur switch no longer
 *  gates it. */
export function BlurRamp({ edge, height, strips = 8, testID }: {
  edge: 'top' | 'bottom';
  height?: number;
  strips?: number;
  testID?: string;
}) {
  const bg = useOptionalBackground();
  const amount = bg ? (bg.appearance.edgeBlurMuted ? 0 : bg.appearance.edgeBlur) : 60;
  if (amount <= 0) return null;
  // Android needs 12+ for expo-blur's dimezis renderer.
  if (Platform.OS === 'android' && Number(Platform.Version) < 31) return null;

  const max = Math.max(2, Math.round(amount * 0.95));
  // Tall enough to start above the changes chip and reach the composer edge.
  const rampHeight = height ?? (140 + Math.round(amount * 0.9));
  const stripHeight = Math.ceil(rampHeight / strips);
  return (
    <View pointerEvents="none" testID={testID} style={[styles.wrap, edge === 'top' ? styles.top : styles.bottom, { height: rampHeight }]}>
      {Array.from({ length: strips }, (_, index) => {
        // index 0 is the outermost strip at the screen edge; ease each step
        // toward the transcript off so the ramp reads as one soft fade.
        const step = edge === 'top' ? index : strips - 1 - index;
        const intensity = Math.max(2, Math.round(max * (1 - step / strips) ** 1.35));
        return (
          <BlurView
            key={index}
            intensity={intensity}
            tint="dark"
            experimentalBlurMethod="dimezisBlurView"
            style={[StyleSheet.absoluteFill, { top: index * stripHeight, height: stripHeight + 1 }]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
