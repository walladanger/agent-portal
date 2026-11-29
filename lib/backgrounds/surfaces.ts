/**
 * Chat chrome surfaces: the round buttons, session-title pill, file chip, status button, message
 * input and both chat bubbles. 'tinted' keeps the theme-colored glass; the neutral options use the
 * same flat greys as Grok Bot's UI (#1f1f1f fill, #282828 edge, #ececec text) and override every
 * bubble style. 'auto' = neutral grey on the Portal theme, tinted elsewhere. Pure module.
 */
import type { ColorTheme } from './color-themes';

export const SURFACE_STYLES = ['auto', 'tinted', 'grey', 'darker', 'darkest', 'glass'] as const;
export type SurfaceStyle = (typeof SURFACE_STYLES)[number];
export const DEFAULT_SURFACE_STYLE: SurfaceStyle = 'auto';
export const isSurfaceStyle = (v: unknown): v is SurfaceStyle => typeof v === 'string' && (SURFACE_STYLES as readonly string[]).includes(v);

export type NeutralSurface = { fill: string; border: string; userFill: string; userBorder: string };

/** Fill + a one-step-lighter edge; the user bubble sits one step lighter again so it still reads as yours. */
export const NEUTRAL_SURFACES: Record<'grey' | 'darker' | 'darkest' | 'glass', NeutralSurface> = {
  grey: { fill: '#1f1f1f', border: '#282828', userFill: '#262626', userBorder: '#303030' },
  darker: { fill: '#191919', border: '#222222', userFill: '#202020', userBorder: '#2a2a2a' },
  darkest: { fill: '#141414', border: '#1e1e1e', userFill: '#1b1b1b', userBorder: '#252525' },
  glass: { fill: 'rgba(31, 31, 31, 0.92)', border: 'rgba(40, 40, 40, 0.95)', userFill: 'rgba(38, 38, 38, 0.94)', userBorder: 'rgba(48, 48, 48, 0.95)' },
};
export const NEUTRAL_TEXT = '#ececec';
export const NEUTRAL_MUTED = '#a3a3a3';

export function resolveSurfaceStyle(style: SurfaceStyle, theme: Pick<ColorTheme, 'id'>): Exclude<SurfaceStyle, 'auto'> {
  if (style === 'auto') return theme.id === 'portal' ? 'grey' : 'tinted';
  return style;
}

export type ChromeTokens = {
  fill: string; fillAlt: string; border: string; altBorder: string; altBorderWidth: number;
  text: string; muted: string; icon: string; ink: string;
};

/** Colors for the chat chrome. `tinted` reproduces the previous theme-colored look exactly. */
export function resolveChrome(style: SurfaceStyle, theme: ColorTheme, glass: { panel: string; panelAlt: string; border: string }): ChromeTokens {
  const s = resolveSurfaceStyle(style, theme);
  if (s === 'tinted') {
    return { fill: glass.panel, fillAlt: glass.panelAlt, border: glass.border, altBorder: 'transparent', altBorderWidth: 0, text: theme.text, muted: theme.textMuted, icon: theme.primarySoft, ink: theme.bgRaised };
  }
  const n = NEUTRAL_SURFACES[s];
  return { fill: n.fill, fillAlt: n.fill, border: n.border, altBorder: n.border, altBorderWidth: 1, text: NEUTRAL_TEXT, muted: NEUTRAL_MUTED, icon: NEUTRAL_TEXT, ink: s === 'glass' ? '#1f1f1f' : n.fill };
}
