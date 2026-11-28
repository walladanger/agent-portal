import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RoundButton } from '@/components/ui/round-button';

/** The round back button in the top-left of every main screen; it opens the home menu. */
export function HomeButton() {
  const { t } = useTranslation();
  const router = useRouter();
  return <RoundButton testID="nav-home-button" icon="chevron-left" iconSize={26} accessibilityLabel={t('common:home.back')} onPress={() => router.navigate('/menu')} />;
}
