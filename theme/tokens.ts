/**
 * Single source of truth for UI colors and design tokens (indigo glass theme).
 * Mirrored as CSS variables in global.css for NativeWind / React Native Reusables.
 * Swap the UI kit later by editing only this file and global.css.
 *
 * The token objects are mutable at runtime: `applyThemeTokens` (used by the
 * built-in color themes in lib/backgrounds/color-themes.ts) updates them in place
 * and notifies subscribers, so `useColorScheme()` consumers re-render live.
 */
export type ThemePalette = {
  bgDeep: string; bg: string; bgRaised: string;
  primary: string; primarySoft: string; onPrimary: string; accent: string; brand: string;
  text: string; textMuted: string; icon: string;
  success: string; warning: string; danger: string;
};
export type ThemeGlass = {
  panel: string; panelStrong: string; panelAlt: string; border: string; borderStrong: string;
  blurIntensity: number; blurTint: 'dark';
};
export type ThemeOverlay = { tint: string; gradient: [string, string, string] };

export const palette: ThemePalette = {
  bgDeep: '#1a0e0a',
  bg: '#1a0e0a',
  bgRaised: '#1f1f1f',
  primary: '#ff7a45',
  primarySoft: '#ff7a45',
  onPrimary: '#ffffff',
  accent: '#ff7a45',
  brand: '#ff7a45',
  text: '#ececec',
  textMuted: '#a3a3a3',
  icon: '#a3a3a3',
  success: '#5ee0b0',
  warning: '#f2c46b',
  danger: '#ff7a90',
};

export const glass: ThemeGlass = {
  /** Translucent panel fill. */
  panel: 'rgba(31, 31, 31, 0.92)',
  panelStrong: 'rgba(31, 31, 31, 0.96)',
  panelAlt: 'rgba(69, 69, 69, 0.35)',
  border: 'rgba(69, 69, 69, 1)',
  borderStrong: 'rgba(90, 90, 90, 1)',
  blurIntensity: 40,
  blurTint: 'dark',
};

export const overlay: ThemeOverlay = {
  /** Tint drawn over the motion background so content stays readable. */
  tint: 'rgba(26, 14, 10, 0.35)',
  gradient: ['#1a0e0a', '#5c2c19', '#ff7a45'],
};

/**
 * Neutral slate surfaces for expanding tool panels. These stay slate whatever
 * color scheme the user picked, so tool menus read as a separate layer.
 */
export const toolPanel = {
  surface: 'rgba(30, 41, 59, 0.9)',
  surfaceRaised: 'rgba(30, 41, 59, 0.97)',
  surfaceAlt: 'rgba(51, 65, 85, 0.55)',
  border: 'rgba(148, 163, 184, 0.18)',
  borderStrong: 'rgba(148, 163, 184, 0.34)',
  text: '#e2e8f0',
  muted: '#94a3b8',
  icon: '#cbd5e1',
  scrim: 'rgba(15, 23, 42, 0.55)',
  scrimSolid: 'rgba(15, 23, 42, 0.9)',
};

/** Chat bubble colors (see lib/backgrounds/bubble-styles.ts). */
export const bubble: {
  userBg: string; userBorder: string; userBorderWidth: number; userText: string; userGradient: [string, string] | null;
  assistantBg: string; assistantBorder: string; assistantBorderWidth: number;
  assistantText: string; assistantMuted: string;
} = {
  userBg: '#262626', userBorder: '#4a4a4a', userBorderWidth: 1, userText: '#ececec', userGradient: null,
  assistantBg: '#1f1f1f', assistantBorder: '#454545', assistantBorderWidth: 1,
  assistantText: '#ececec', assistantMuted: '#a3a3a3',
};

/** Chat chrome surfaces (see lib/backgrounds/surfaces.ts); defaults = the tinted indigo look. */
export const chrome = {
  fill: '#1f1f1f', fillAlt: '#1f1f1f', border: '#454545', altBorder: '#454545', altBorderWidth: 1,
  text: '#ececec', muted: '#a3a3a3', icon: '#ececec', ink: '#1f1f1f', userFill: '#262626', userBorder: '#4a4a4a',
};

export const radius = { sm: 8, md: 12, lg: 18, xl: 24 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

/** Font families (undefined = platform default) and the app text scale (stacks with OS scale). */
export const typography: { sans?: string; sansBold?: string; mono?: string; scale: number } = { scale: 1 };

/** Active icon pack used by components/ui/icon.tsx. */
export const iconSettings: { pack: 'material' | 'lucide' | 'phosphor' | 'tabler' } = { pack: 'material' };

export const tokens = { palette, glass, bubble, chrome, overlay, toolPanel, radius, spacing, typography, iconSettings };
export type Tokens = typeof tokens;

let version = 0;
const listeners = new Set<() => void>();

export type ThemeTokensPatch = {
  palette?: Partial<ThemePalette>;
  glass?: Partial<ThemeGlass>;
  overlay?: Partial<ThemeOverlay>;
  bubble?: Partial<typeof bubble>;
  chrome?: Partial<typeof chrome>;
  radius?: Partial<typeof radius>;
  spacing?: Partial<typeof spacing>;
  typography?: Partial<typeof typography>;
  iconSettings?: Partial<typeof iconSettings>;
};

export function applyThemeTokens(next: ThemeTokensPatch) {
  Object.assign(palette, next.palette);
  Object.assign(glass, next.glass);
  Object.assign(overlay, next.overlay);
  if (next.bubble) Object.assign(bubble, next.bubble);
  if (next.chrome) Object.assign(chrome, next.chrome);
  Object.assign(radius, next.radius);
  Object.assign(spacing, next.spacing);
  if (next.typography) Object.assign(typography, next.typography);
  Object.assign(iconSettings, next.iconSettings);
  version += 1;
  listeners.forEach((l) => l());
}
export function subscribeThemeTokens(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function getThemeTokensVersion() {
  return version;
}
