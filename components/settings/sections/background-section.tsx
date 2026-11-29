import { useTranslation } from 'react-i18next';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { BackgroundLayer } from '@/components/background/motion-background';
import { NumericSlider } from '@/components/ui/numeric-slider';
import { SCHEME_IDS, SCHEMES } from '@/lib/backgrounds/schemes';
import { useBackground } from '@/providers/background-context';
import { SettingSwitchRow, type Palette } from './setting-rows';

/** Settings > Appearance: scheme swatches, brightness, motion, match-icon. */
export function BackgroundSection({ palette }: { palette: Palette }) {
  const { t } = useTranslation();
  const bg = useBackground();
  const { appearance, settings, selectScheme, updateAppearance } = bg;
  return (
    <View style={styles.section} testID="appearance-schemes">
      <View style={[styles.preview, { borderColor: palette.chromeBorder ?? palette.border }]} testID="background-preview">
        <BackgroundLayer settings={settings} width={PREVIEW_W} height={PREVIEW_H} />
      </View>
      <Text variant="labelLarge" style={{ color: palette.text }}>{t('settings:schemes.title')}</Text>
      <Text variant="bodySmall" style={{ color: palette.muted }}>{t('settings:schemes.hint')}</Text>
      <View style={styles.swatchGrid}>
        {SCHEME_IDS.map((id) => {
          const scheme = SCHEMES[id];
          const active = appearance.schemeId === id;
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
                <Text numberOfLines={1} style={styles.schemeLabel}>{t(`settings:schemes.names.${id}`)}</Text>
              </LinearGradient>
            </Pressable>
          );
        })}
      </View>
      <View testID="appearance-brightness">
        <NumericSlider
          label={t('settings:schemes.brightness')}
          minimum={0}
          maximum={1}
          step={0.05}
          value={appearance.brightness}
          valueLabel={`${Math.round(appearance.brightness * 100)}%`}
          palette={palette}
          onValueChange={(brightness) => updateAppearance({ brightness })}
        />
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

const styles = StyleSheet.create({
  section: { gap: 12, paddingBottom: 8 },
  preview: { alignSelf: 'center', borderRadius: 14, borderWidth: 1, height: PREVIEW_H, overflow: 'hidden', width: PREVIEW_W },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  schemeTile: { borderRadius: 16, borderWidth: 2, overflow: 'hidden', width: '47%', minWidth: 132, height: 72 },
  schemeFill: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10, paddingVertical: 8 },
  schemeLabel: { color: '#ececec', fontSize: 13, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
});
