import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from 'react-native-paper';

import { tokens } from '@/theme/tokens';

export type TileColors = {
  surface: string;
  border: string;
  text: string;
  muted: string;
  tint: string;
  activeBorder?: string;
};

/** Slate palette shared by every expanding tool panel. */
export const toolTileColors: TileColors = {
  surface: tokens.toolPanel.surfaceAlt,
  border: tokens.toolPanel.border,
  text: tokens.toolPanel.text,
  muted: tokens.toolPanel.muted,
  tint: tokens.toolPanel.icon,
  activeBorder: tokens.toolPanel.borderStrong,
};

export type TileGridItem = {
  id: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  label: string;
  hint?: string;
  value?: string;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  active?: boolean;
  disabled?: boolean;
  wide?: boolean;
  onPress: () => void;
};

type ToolTileProps = {
  icon: TileGridItem['icon'];
  label: string;
  hint?: string;
  value?: string;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  active?: boolean;
  disabled?: boolean;
  dense?: boolean;
  panel?: boolean;
  colors?: TileColors;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  onPress: () => void;
};

/** One tile: icon chip, label, optional value/hint, or custom content. */
export function ToolTile({ icon, label, hint, value, testID, accessibilityLabel, accessibilityHint, active = false, disabled = false, dense = false, panel = false, colors = toolTileColors, style, children, onPress }: ToolTileProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        dense ? styles.tileDense : styles.tileRoom,
        panel && styles.tilePanel,
        {
          backgroundColor: colors.surface,
          borderColor: active ? colors.activeBorder ?? colors.tint : colors.border,
        },
        active && styles.tileActive,
        disabled && styles.tileDisabled,
        pressed && styles.tilePressed,
        style,
      ]}>
      <View style={styles.tileTop}>
        <View style={[styles.iconChip, dense && styles.iconChipDense, panel && styles.iconChipPanel, { backgroundColor: active ? `${colors.tint}26` : colors.surface, borderColor: colors.border }]}>
          <MaterialCommunityIcons name={icon} size={panel ? 30 : dense ? 20 : 24} color={active ? colors.text : colors.tint} />
        </View>
        <MaterialCommunityIcons name="chevron-right" size={panel ? 22 : 18} color={colors.muted} />
      </View>
      <View style={styles.tileBody}>
        <Text numberOfLines={dense || panel ? 2 : 1} style={[styles.label, dense && styles.labelDense, panel && styles.labelPanel, { color: colors.text }]}>{label}</Text>
        {value ? <Text numberOfLines={1} style={[styles.value, { color: colors.tint }]}>{value}</Text> : null}
        {children}
        {hint ? <Text numberOfLines={panel ? 3 : dense ? 2 : 2} style={[styles.hint, dense && styles.hintDense, panel && styles.hintPanel, { color: colors.muted }]}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

export function TileGrid({ items, colors = toolTileColors, columns = 2, dense = false, panel = false, fill = false, hideHints = false, style }: {
  items: TileGridItem[];
  colors?: TileColors;
  columns?: 1 | 2 | 3;
  dense?: boolean;
  panel?: boolean;
  fill?: boolean;
  hideHints?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const basis = columns === 1 ? '100%' : columns === 3 ? '31%' : '47%';
  return (
    <View style={[styles.grid, fill && styles.gridFill, style]}>
      {items.map((item) => (
        <ToolTile
          key={item.id}
          {...item}
          hint={hideHints ? undefined : item.hint}
          accessibilityHint={hideHints ? item.accessibilityHint : item.accessibilityHint}
          colors={colors}
          dense={dense}
          panel={panel}
          style={item.wide ? styles.wide : { flexBasis: basis, flexGrow: 1, minWidth: columns === 3 ? 0 : 132 }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  /** Lets the grid take the leftover height so wrapped rows stretch to fill the screen. */
  gridFill: { flexGrow: 1, alignContent: 'stretch' },
  tile: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, overflow: 'hidden', padding: 14, justifyContent: 'space-between', gap: 12 },
  tileRoom: { minHeight: 126 },
  tileDense: { minHeight: 92, borderRadius: 18, padding: 12, gap: 8 },
  tilePanel: { minHeight: 150, borderRadius: 24, padding: 18, gap: 16 },
  tileActive: { borderWidth: 1 },
  tileDisabled: { opacity: 0.45 },
  tilePressed: { opacity: 0.78 },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  iconChip: { width: 44, height: 44, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  iconChipDense: { width: 36, height: 36, borderRadius: 12 },
  iconChipPanel: { width: 58, height: 58, borderRadius: 19 },
  tileBody: { gap: 3, minWidth: 0 },
  label: { fontSize: 17, fontWeight: '700' },
  labelDense: { fontSize: 15, fontWeight: '600' },
  labelPanel: { fontSize: 19 },
  value: { fontSize: 12, fontWeight: '600' },
  hint: { fontSize: 12.5, lineHeight: 17 },
  hintDense: { fontSize: 11, lineHeight: 14 },
  hintPanel: { fontSize: 12.5, lineHeight: 17 },
  wide: { flexBasis: '100%', flexGrow: 0, minWidth: '100%' },
});
