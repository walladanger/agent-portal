/**
 * Home-screen icon swaps. On Android the config plugin registers one activity-alias
 * per scheme (except the default Portal icon, which is MainActivity). Failures are
 * swallowed so a missing native module (web, Expo Go, an older build) never crashes the app.
 */
import { Platform } from 'react-native';

import { DEFAULT_SCHEME, type SchemeId } from '@/lib/backgrounds/schemes';

export async function syncAppIcon(schemeId: SchemeId, match: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const mod = await import('expo-runtime-app-icon');
    const setAppIcon = mod.setAppIcon;
    if (typeof setAppIcon !== 'function') return;
    // Portal is the default launcher icon, so we reset the alias set instead of enabling a second Portal alias.
    const name = !match || schemeId === DEFAULT_SCHEME ? null : schemeId;
    await setAppIcon(name);
  } catch {
    // Native module unavailable or the switch was rejected — leave the current icon in place.
  }
}
