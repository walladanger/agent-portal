/**
 * Home-screen icon swaps. On Android the config plugin registers one activity-alias
 * per chromatic scheme. The default MainActivity icon is the flat grey BG4, used
 * when "Match app icon to color" is off, on a fresh install, and for the grey scheme
 * itself. Failures are swallowed so a missing native module (web, Expo Go, an older
 * build) never crashes the app.
 */
import { Platform } from 'react-native';

import { iconAliasFor, type SchemeId } from '@/lib/backgrounds/schemes';

export async function syncAppIcon(schemeId: SchemeId, match: boolean, customColor?: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const mod = await import('expo-runtime-app-icon');
    const setAppIcon = mod.setAppIcon;
    if (typeof setAppIcon !== 'function') return;
    // null resets to the default (grey) launcher. Portal orange is an alias, enabled only when matching is on.
    const name = iconAliasFor(schemeId, match, customColor);
    await setAppIcon(name);
  } catch {
    // Native module unavailable or the switch was rejected — leave the current icon in place.
  }
}
