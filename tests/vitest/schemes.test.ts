import { describe, expect, it } from 'vitest';

import { DEFAULT_APPEARANCE, normalizeAppearance, resolveThemeTokens } from '../../lib/backgrounds/appearance';
import { deltaE00, hueDistance } from '../../lib/backgrounds/color-math';
import { contrastRatio, hexToRgb } from '../../lib/backgrounds/color-themes';
import { compositeGradientColor } from '../../lib/backgrounds/gradient-presets';
import {
  CHROME,
  DEFAULT_SCHEME,
  SCHEME_IDS,
  SCHEMES,
  clampBrightness,
  schemeBaseContrast,
  schemeColors,
  schemeFromLegacy,
  schemeGradient,
} from '../../lib/backgrounds/schemes';
import { BACKGROUND_DEFAULTS, normalizePresets, normalizeSettings, PRESET_SCHEMA } from '../../lib/backgrounds/settings';

describe('color schemes', () => {
  it('defaults to Portal orange and exposes a small set of schemes', () => {
    expect(DEFAULT_SCHEME).toBe('portal');
    expect(SCHEME_IDS).toEqual(['portal', 'ember', 'blue', 'purple', 'green', 'grey']);
    expect(DEFAULT_APPEARANCE).toMatchObject({ schemeId: 'portal', brightness: 0.5, motion: true, matchIcon: true });
    expect(SCHEMES.portal.accent).toBe('#ff7a45');
  });

  it('normalizes stored values and maps legacy themes/gradients onto the nearest scheme', () => {
    expect(normalizeAppearance({}).schemeId).toBe('portal');
    expect(normalizeAppearance({ schemeId: 'green', brightness: 0.8, motion: false, matchIcon: false })).toMatchObject({
      schemeId: 'green', brightness: 0.8, motion: false, matchIcon: false,
    });
    expect(normalizeAppearance({ schemeId: 'neon', brightness: 4 }).schemeId).toBe('portal');
    expect(normalizeAppearance({ schemeId: 'neon', brightness: 4 }).brightness).toBe(1);
    expect(clampBrightness(-2)).toBe(0);
    expect(schemeFromLegacy({ themeId: 'portal' })).toBe('portal');
    expect(schemeFromLegacy({ themeId: 'emberNight' })).toBe('ember');
    expect(schemeFromLegacy({ themeId: 'deepIndigo' })).toBe('purple');
    expect(schemeFromLegacy({ themeId: 'abyssBlue' })).toBe('blue');
    expect(schemeFromLegacy({ themeId: 'cosmicTeal' })).toBe('green');
    expect(schemeFromLegacy({ colorA: '#ff5a1f', colorBack: '#170a05' })).toBe('portal');
    expect(schemeFromLegacy({ colorA: '#9ca3af', colorBack: '#0a0a0c' })).toBe('grey');
    expect(normalizeAppearance({ themeId: 'royalPurple' }).schemeId).toBe('purple');
    expect(normalizeAppearance({ themeId: 'portal', bubbleStyle: 'solid', surface: 'tinted' }).schemeId).toBe('portal');
  });

  it('builds a bottom-bright gradient whose colors match the scheme (and the icon)', () => {
    const g = schemeGradient('portal');
    expect(g).toMatchObject({ kind: 'gradient', colorA: '#ff7a45', colorB: '#5c2b17', colorBack: '#1f0e08', glowPosition: 'bottom', intensity: 1, motion: true });
    expect(BACKGROUND_DEFAULTS.gradient).toMatchObject({ colorA: '#ff7a45', colorB: '#5c2b17', colorBack: '#1f0e08', glowPosition: 'bottom', intensity: 1 });
  });

  it('always uses Grok Bot grey chat surfaces with a brighter rim', () => {
    expect(CHROME).toMatchObject({ fill: '#1f1f1f', border: '#454545', userFill: '#262626', userBorder: '#4a4a4a', text: '#ececec', muted: '#a3a3a3' });
    for (const id of SCHEME_IDS) {
      const tokens = resolveThemeTokens(normalizeAppearance({ schemeId: id }));
      expect(tokens.chrome.fill).toBe('#1f1f1f');
      expect(tokens.chrome.border).toBe('#454545');
      expect(tokens.bubble.userBg).toBe('#262626');
      expect(tokens.bubble.assistantBg).toBe('#1f1f1f');
      expect(tokens.bubble.userGradient).toBeNull();
      expect(tokens.bubble.userText).toBe('#ececec');
      expect(tokens.palette.brand).toBe(schemeColors(id).accent);
    }
  });

  it.each(SCHEME_IDS.flatMap((id) => [0, 0.25, 0.5, 0.75, 1].map((b) => [id, b] as const)))(
    '%s at brightness %s keeps body and muted text at WCAG AA on the base and on chrome',
    (id, brightness) => {
      expect(schemeBaseContrast(id, brightness, CHROME.text)).toBeGreaterThanOrEqual(4.5);
      expect(schemeBaseContrast(id, brightness, CHROME.muted)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.text), hexToRgb(CHROME.fill))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.muted), hexToRgb(CHROME.fill))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.text), hexToRgb(CHROME.userFill))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('migrates saved looks to schema 5 and the nearest scheme', () => {
    expect(PRESET_SCHEMA).toBe(5);
    const [p] = normalizePresets([{
      id: 'old', name: 'Night', schema: 2,
      settings: { kind: 'swirl', colorA: '#6d5cff', colorB: '#1a1446', colorBack: '#0b0a2a', speed: 1, density: 0.5, intensity: 0.5, blur: 0, opacity: 1 },
      appearance: { themeId: 'deepIndigo', skinId: 'glass', uiFont: 'system', codeFont: 'system', textScale: 1, iconPack: 'material' },
    }]);
    expect(p.schema).toBe(5);
    expect(p.appearance?.schemeId).toBe('purple');
    expect(p.settings.kind).toBe('gradient');
    expect(p.settings.glowPosition).toBe('bottom');
    expect(p.settings.colorA).toBe(SCHEMES.purple.accent);
    const [q] = normalizePresets([{
      id: 'o', name: 'Orange night', schema: 4,
      settings: { ...normalizeSettings({ kind: 'gradient', colorA: '#ff5a1f', colorB: '#3d1a0b', colorBack: '#170a05' }) },
      appearance: { themeId: 'portal' },
    }]);
    expect(q.appearance?.schemeId).toBe('portal');
    expect(q.settings.colorBack).toBe(SCHEMES.portal.base);
    expect(q.settings.glowPosition).toBe('bottom');
  });

  it('keeps mid, base and tile the same hue as the icon highlight (grey stays neutral)', () => {
    for (const id of SCHEME_IDS) {
      const s = SCHEMES[id];
      expect(s.accent).toBe(s.rim);
      if (id === 'grey') continue;
      expect(hueDistance(s.accent, s.mid), id + ' mid').toBeLessThan(8);
      expect(hueDistance(s.accent, s.base), id + ' base').toBeLessThan(8);
      expect(hueDistance(s.accent, s.tile), id + ' tile').toBeLessThan(8);
    }
  });

  it('composites a bottom glow within a small delta-E of the icon highlight', () => {
    for (const id of SCHEME_IDS) {
      const bottom = compositeGradientColor(schemeGradient(id), 1);
      const dE = deltaE00(bottom, SCHEMES[id].accent);
      expect(dE, `${id} ${bottom} vs ${SCHEMES[id].accent}`).toBeLessThan(2);
    }
  });
});
