import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * A small circular glass button (back, new chat, attach). One shared look keeps
 * the simplified chrome consistent across chat, home and the other screens.
 */
export function RoundButton({
  icon,
  onPress,
  accessibilityLabel,
  testID,
  size = 40,
  iconSize,
  disabled = false,
  loading = false,
  variant = 'glass',
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'glass' | 'solid' | 'plain';
}) {
  const palette = Colors[useColorScheme() ?? 'light'];
  const solid = variant === 'solid';
  const color = solid ? palette.chromeInk : palette.onChrome;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      hitSlop={6}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size },
        variant === 'glass' && { backgroundColor: palette.chrome, borderColor: palette.chromeBorder, borderWidth: StyleSheet.hairlineWidth },
        solid && { backgroundColor: palette.onChrome },
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
      ]}>
      {loading ? <ActivityIndicator size="small" color={color} /> : <MaterialCommunityIcons name={icon} size={iconSize ?? Math.round(size * 0.55)} color={color} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
