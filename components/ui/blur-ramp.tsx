import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';

import { tokens } from '@/theme/tokens';

/** Stacked blur strips that ramp in strength toward one screen edge: faint where
 *  the transcript enters, strongest at the chrome so scrolling text dissolves
 *  instead of being sliced by a hard border. */
export function BlurRamp({ edge, height = 72, strips = 4, max = 24, testID }: {
  edge: 'top' | 'bottom';
  height?: number;
  strips?: number;
  max?: number;
  testID?: string;
}) {
  // Android needs 12+ for expo-blur's dimezis renderer; the skin's blur switch
  // also turns the ramp off entirely.
  const canBlur = tokens.glass.blurIntensity > 0 && (Platform.OS !== 'android' || Number(Platform.Version) >= 31);
  if (!canBlur) {
    return null;
  }
  const stripHeight = Math.ceil(height / strips);
  return (
    <View pointerEvents="none" testID={testID} style={[styles.wrap, edge === 'top' ? styles.top : styles.bottom, { height }]}>
      {Array.from({ length: strips }, (_, index) => {
        // index 0 is the outermost strip at the screen edge; ease each step
        // toward the transcript off so the ramp reads as one soft fade.
        const step = edge === 'top' ? index : strips - 1 - index;
        const intensity = Math.max(2, Math.round(max * (1 - step / strips) ** 1.5));
        return (
          <BlurView
            key={index}
            intensity={intensity}
            tint={tokens.glass.blurTint}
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