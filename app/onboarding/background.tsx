import { useTranslation } from 'react-i18next';
import { Button, Text } from 'react-native-paper';

import { LookPreview } from '@/components/onboarding/look-preview';
import { OnboardingHelp } from '@/components/onboarding/onboarding-help';
import { OnboardingStep } from '@/components/onboarding/onboarding-step';
import { useOnboardingNavigation } from '@/components/onboarding/use-onboarding-navigation';
import { SettingSwitchRow } from '@/components/settings/sections/setting-rows';
import { NumericSlider } from '@/components/ui/numeric-slider';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useBackground } from '@/providers/background-context';

export default function OnboardingBackgroundScreen() {
  const { t } = useTranslation();
  const navigation = useOnboardingNavigation('background');
  const palette = Colors[useColorScheme() ?? 'light'];
  const { appearance, settings, updateAppearance } = useBackground();
  return (
    <OnboardingStep step="background" title={t('onboarding:background.title')} subtitle={t('onboarding:background.subtitle')} testID="onboarding-background" footer={
      <>
        <Button style={{ marginRight: 'auto' }} testID="onboarding-background-skip" onPress={navigation.next}>{t('onboarding:permissions.skip')}</Button>
        <Button mode="contained" testID="onboarding-background-continue" onPress={navigation.next}>{t('onboarding:permissions.continue')}</Button>
      </>
    }>
      <LookPreview testID="onboarding-background-preview" background={settings} />
      <OnboardingHelp testID="onboarding-background-help" summary={t('onboarding:help.background.summary')} details={t('onboarding:help.background.details', { returnObjects: true }) as string[]} />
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
      <SettingSwitchRow
        palette={palette}
        title={t('settings:schemes.motion')}
        description={t('settings:schemes.motionHint')}
        value={appearance.motion}
        onValueChange={(motion) => updateAppearance({ motion })}
      />
      <Text testID="onboarding-background-later" variant="bodySmall" style={{ color: palette.muted }}>{t('onboarding:background.later')}</Text>
    </OnboardingStep>
  );
}
