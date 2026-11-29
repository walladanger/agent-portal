import { describe, expect, it } from 'vitest';

import { DEFAULT_APPEARANCE, normalizeAppearance, resolveThemeTokens } from '../../lib/backgrounds/appearance';
import { COLOR_THEME_IDS, COLOR_THEMES, contrastRatio, hexToRgb, blend } from '../../lib/backgrounds/color-themes';
import {
  DEFAULT_SURFACE_STYLE,
  NEUTRAL_MUTED,
  NEUTRAL_SURFACES,
  NEUTRAL_TEXT,
  resolveChrome,
  resolveSurfaceStyle,
  SURFACE_STYLES,
} from '../../lib/backgrounds/surfaces';

const parseColor = (c: string): [number, number, number, number] => {
  const m = c.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  if (m) return [+m[1], +m[2], +m[3], +m[4]];
  const rgb = hexToRgb(c);
  return [rgb[0], rgb[1], rgb[2], 1];
};

const over = (fg: string, bg: string) => {
  const [r, g, b, a] = parseColor(fg);
  const base = hexToRgb(bg);
  return blend([r, g, b], a, base);
};

/** Typical page and highlight colors a translucent surface might sit on. */
const BACKDROPS = ['#0e0e0e', '#121212', '#170a05', '#ff5a1f', '#c2410c', '#f6f1ea', '#0b0a2a', '#5b4ae8'];

describe('chat chrome surfaces', () => {
  it('defaults to auto (grey on Portal, tinted elsewhere) and normalizes stored values', () => {
    expect(DEFAULT_SURFACE_STYLE).toBe('auto');
    expect(normalizeAppearance({}).surface).toBe('auto');
    expect(normalizeAppearance({ surface: 'darkest' }).surface).toBe('darkest');
    expect(normalizeAppearance({ surface: 'neon' }).surface).toBe('auto');
    expect(resolveSurfaceStyle('auto', COLOR_THEMES.portal)).toBe('grey');
    expect(resolveSurfaceStyle('auto', COLOR_THEMES.deepIndigo)).toBe('tinted');
    expect(resolveSurfaceStyle('auto', COLOR_THEMES.emberNight)).toBe('tinted');
    expect(SURFACE_STYLES).toEqual(['auto', 'tinted', 'grey', 'darker', 'darkest', 'glass']);
  });

  it('uses the Grok Bot greys for the named options', () => {
    expect(NEUTRAL_SURFACES.grey).toMatchObject({ fill: '#1f1f1f', border: '#282828' });
    expect(NEUTRAL_SURFACES.darker).toMatchObject({ fill: '#191919', border: '#222222' });
    expect(NEUTRAL_SURFACES.darkest).toMatchObject({ fill: '#141414', border: '#1e1e1e' });
    expect(NEUTRAL_TEXT).toBe('#ececec');
    expect(NEUTRAL_MUTED).toBe('#a3a3a3');
    const chrome = resolveThemeTokens(normalizeAppearance({ themeId: 'portal', surface: 'grey' })).chrome;
    expect(chrome).toMatchObject({ fill: '#1f1f1f', border: '#282828', text: '#ececec', muted: '#a3a3a3', icon: '#ececec' });
  });

  it('overrides every bubble style with flat greys (no theme tint, no gradient)', () => {
    for (const style of ['theme', 'solid', 'outline', 'gradient', 'soft', 'charcoal'] as const) {
      const b = resolveThemeTokens(normalizeAppearance({ themeId: 'portal', bubbleStyle: style, surface: 'grey' })).bubble;
      expect(b.userBg).toBe('#262626');
      expect(b.assistantBg).toBe('#1f1f1f');
      expect(b.userText).toBe('#ececec');
      expect(b.assistantText).toBe('#ececec');
      expect(b.userGradient).toBeNull();
      expect(b.userBorder).not.toMatch(/255, 90, 31/);
      expect(b.assistantBorder).not.toMatch(/255, 90, 31/);
    }
  });

  it('keeps tinted chrome and bubbles on the theme colors', () => {
    const tokens = resolveThemeTokens(normalizeAppearance({ themeId: 'portal', bubbleStyle: 'solid', surface: 'tinted' }));
    expect(tokens.bubble.userBg).toBe('#ff5a1f');
    expect(tokens.chrome.icon).toBe(COLOR_THEMES.portal.primarySoft);
    expect(tokens.chrome.fill).toContain(String(COLOR_THEMES.portal.panelRgb[0]));
  });

  it.each(COLOR_THEME_IDS.flatMap((id) => (['grey', 'darker', 'darkest', 'glass'] as const).map((s) => [id, s] as const)))(
    '%s / %s keeps chrome and bubble text at WCAG AA',
    (id, style) => {
      const th = COLOR_THEMES[id];
      const glass = { panel: 'rgba(0,0,0,0.55)', panelAlt: 'rgba(0,0,0,0.16)', border: 'rgba(255,255,255,0.10)' };
      const chrome = resolveChrome(style, th, glass);
      const tokens = resolveThemeTokens(normalizeAppearance({ themeId: id, surface: style }));
      const fills = [chrome.fill, chrome.fillAlt, tokens.bubble.userBg, tokens.bubble.assistantBg];
      for (const fill of fills) {
        for (const backdrop of BACKDROPS) {
          const surface = over(fill, backdrop);
          expect(contrastRatio(hexToRgb(chrome.text), surface), `text on ${fill} over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(hexToRgb(chrome.muted), surface), `muted on ${fill} over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(hexToRgb(tokens.bubble.userText), surface), `bubble text on ${fill} over ${backdrop}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
});
