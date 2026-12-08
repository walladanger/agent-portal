import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { ColorPickerModal } from '@/components/settings/appearance/color-picker';
import { BackgroundLayer } from '@/components/background/motion-background';
import { NumericSlider } from '@/components/ui/numeric-slider';
import { luminance, hexToRgb } from '@/lib/backgrounds/color-themes';
import { paletteFromHighlight, PRESET_SCHEME_IDS, SCHEMES } from '@/lib/backgrounds/schemes';
import { useBackground } from '@/providers/background-context';
import { SettingSwitchRow, type Palette } from './setting-rows';

/** Settings > Appearance: scheme swatches, custom color, brightness, motion, match-icon. */
export function BackgroundSection({ palette }: { palette: Palette }) {
  const { t } = useTranslation();
  const bg = useBackground();
  const { appearance, settings, selectScheme, updateAppearance } = bg;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [orbIndex, setOrbIndex] = useState<number | null>(null);
  const customActive = appearance.schemeId === 'custom';
  const customPalette = paletteFromHighlight(appearance.customColor);

  const applyCustom = (hex: string) => {
    updateAppearance({ schemeId: 'custom', customColor: hex });
  };

  const openCustom = () => {
    if (!customActive) {
      // Seed the picker with the current scheme's highlight so the first opening feels continuous.
      const seed = appearance.schemeId === 'custom' ? appearance.customColor : SCHEMES[appearance.schemeId].accent;
      updateAppearance({ schemeId: 'custom', customColor: seed });
    }
    setPickerOpen(true);
  };

  return (
    <View style={styles.section} testID="appearance-schemes">
      <View style={[styles.preview, { borderColor: palette.chromeBorder ?? palette.border }]} testID="background-preview">
        <BackgroundLayer settings={settings} width={PREVIEW_W} height={PREVIEW_H} />
      </View>
      <Text variant="labelLarge" style={{ color: palette.text }}>{t('settings:schemes.title')}</Text>
      <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.hint')}</Text>
      <View style={styles.swatchGrid}>
        {PRESET_SCHEME_IDS.map((id) => {
          const scheme = SCHEMES[id];
          const active = appearance.schemeId === id;
          const labelDark = luminance(hexToRgb(scheme.accent)) > 0.45;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(`settings:schemes.names.${id}`)}
              testID={`appearance-scheme-${id}`}
              onPress={() => selectScheme(id)}
              style={[styles.schemeTile, { borderColor: active ? palette.tint : palette.border }]}>
              <LinearGradient colors={[scheme.base, scheme.mid, scheme.accent]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.schemeFill}>
                <Text numberOfLines={1} style={[styles.schemeLabel, { color: labelDark ? '#1f1f1f' : '#ececec', textShadowColor: labelDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.65)' }]}>{t(`settings:schemes.names.${id}`)}</Text>
              </LinearGradient>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: customActive }}
          accessibilityLabel={t('settings:schemes.names.custom')}
          testID="appearance-scheme-custom"
          onPress={openCustom}
          style={[styles.schemeTile, { borderColor: customActive ? palette.tint : palette.border }]}>
          <LinearGradient colors={[customPalette.base, customPalette.mid, customPalette.accent]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.schemeFill}>
            <Text numberOfLines={1} style={styles.schemeLabel}>{t('settings:schemes.names.custom')}</Text>
          </LinearGradient>
        </Pressable>
      </View>
      {pickerOpen ? (
        <ColorPickerModal
          title={t('settings:schemes.names.custom')}
          value={appearance.customColor}
          palette={palette}
          onChange={applyCustom}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
      <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.customHint')}</Text>
      <Text variant="labelLarge" style={{ color: palette.text }}>{t('settings:schemes.orbTitle')}</Text>
      <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.orbHint')}</Text>
      <View style={styles.orbRow} testID="appearance-orbs">
        {appearance.orbColors.map((hex, index) => (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={t('settings:schemes.orbSlot', { index: index + 1 })}
            testID={`appearance-orb-${index}`}
            onPress={() => setOrbIndex(index)}
            style={[styles.orb, { backgroundColor: hex, borderColor: palette.border }]}
          />
        ))}
        {appearance.orbColors.length < 3 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('settings:schemes.orbAdd')}
            testID="appearance-orb-add"
            onPress={() => setOrbIndex(appearance.orbColors.length)}
            style={[styles.orb, { borderColor: palette.border }]}>
            <Text style={{ color: palette.muted, fontSize: 20, lineHeight: 24 }}>+</Text>
          </Pressable>
        ) : null}
        {appearance.orbColors.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('settings:schemes.orbClear')}
            testID="appearance-orb-clear"
            onPress={() => { setOrbIndex(null); updateAppearance({ orbColors: [] }); }}
            style={[styles.orbClear, { borderColor: palette.border }]}>
            <Text style={{ color: palette.muted }}>{t('settings:schemes.orbClear')}</Text>
          </Pressable>
        ) : null}
      </View>
      {orbIndex != null ? (
        <ColorPickerModal
          title={t('settings:schemes.orbTitle')}
          value={appearance.orbColors[orbIndex] ?? DEFAULT_ORB_COLOR}
          palette={palette}
          onChange={(hex) => {
            const next = [...appearance.orbColors];
            if (orbIndex < next.length) next[orbIndex] = hex; else next.push(hex);
            updateAppearance({ orbColors: next });
          }}
          onClose={() => setOrbIndex(null)}
        />
      ) : null}
      <View testID="appearance-edge-blur">
        <NumericSlider
          label={t('settings:schemes.edgeBlur')}
          minimum={0}
          maximum={100}
          step={5}
          muted={appearance.edgeBlurMuted}
          mutedLabel={t('settings:schemes.edgeBlur')}
          onToggleMuted={() => updateAppearance({ edgeBlurMuted: !appearance.edgeBlurMuted })}
          value={appearance.edgeBlur}
          valueLabel={appearance.edgeBlurMuted ? t('common:labels.off') : `${appearance.edgeBlur}%`}
          palette={palette}
          onValueChange={(edgeBlur) => updateAppearance({ edgeBlur })}
        />
        <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.edgeBlurHint')}</Text>
      </View>
      <View testID="appearance-bubble-transparency">
        <NumericSlider
          label={t('settings:schemes.bubbleTransparency')}
          minimum={0}
          maximum={20}
          step={1}
          muted={appearance.bubbleTransparencyMuted}
          mutedLabel={t('settings:schemes.bubbleTransparency')}
          onToggleMuted={() => updateAppearance({ bubbleTransparencyMuted: !appearance.bubbleTransparencyMuted })}
          value={appearance.bubbleTransparency}
          valueLabel={appearance.bubbleTransparencyMuted ? t('common:labels.off') : `${appearance.bubbleTransparency}%`}
          palette={palette}
          onValueChange={(bubbleTransparency) => updateAppearance({ bubbleTransparency })}
        />
        <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.bubbleTransparencyHint')}</Text>
      </View>
      <View testID="appearance-motion">
        <SettingSwitchRow
          palette={palette}
          title={t('settings:schemes.motion')}
          description={t('settings:schemes.motionHint')}
          value={appearance.motion}
          onValueChange={(motion) => updateAppearance({ motion })}
        />
      </View>
      <View testID="appearance-match-icon">
        <SettingSwitchRow
          palette={palette}
          title={t('settings:schemes.matchIcon')}
          description={t('settings:schemes.matchIconHint')}
          value={appearance.matchIcon}
          onValueChange={(matchIcon) => updateAppearance({ matchIcon })}
        />
        <Text variant="bodySmall" style={{ color: palette.muted, marginTop: 6 }}>{t('settings:schemes.matchIconCustomNote')}</Text>
      </View>
    </View>
  );
}

export function ChipRow<T extends string>({ options, value, onChange, palette }: { options: { id: T; label: string; fontFamily?: string }[]; value: T; onChange: (id: T) => void; palette: Palette }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: value === o.id }} onPress={() => onChange(o.id)}
          style={[styles.chip, { borderColor: value === o.id ? palette.tint : palette.border, backgroundColor: value === o.id ? palette.surfaceAlt : palette.surface }]}>
          <Text style={{ color: palette.text, fontFamily: o.fontFamily }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const PREVIEW_W = 240;
const PREVIEW_H = 130;
const DEFAULT_ORB_COLOR = '#6d5cff';

const styles = StyleSheet.create({
  section: { gap: 12, paddingBottom: 8 },
  preview: { alignSelf: 'center', borderRadius: 14, borderWidth: 1, height: PREVIEW_H, overflow: 'hidden', width: PREVIEW_W },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  schemeTile: { borderRadius: 16, borderWidth: 2, overflow: 'hidden', width: '47%', minWidth: 132, height: 72 },
  schemeFill: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10, paddingVertical: 8 },
  schemeLabel: { color: '#ececec', fontSize: 13, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  orbRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  orb: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  orbClear: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
});
