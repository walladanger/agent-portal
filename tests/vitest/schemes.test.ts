import { afterEach, describe, expect, it } from 'vitest';

import { DEFAULT_APPEARANCE, normalizeAppearance, resolveThemeTokens } from '../../lib/backgrounds/appearance';
import { deltaE00, hueDistance } from '../../lib/backgrounds/color-math';
import { contrastRatio, hexToRgb, luminance } from '../../lib/backgrounds/color-themes';
import { compositeGradientColor, gradientLayers } from '../../lib/backgrounds/gradient-presets';
import { DEFAULT_GRADIENT_TOP_FADE, setGradientTopFade } from '../../lib/backgrounds/gradient-top-fade';
import {
  CHROME,
  DEFAULT_SCHEME,
  LOW_SATURATION,
  PRESET_SCHEME_IDS,
  SCHEME_IDS,
  SCHEMES,
  clampBrightness,
  colorsFromHighlight,
  iconAliasFor,
  nearestPresetIcon,
  paletteFromHighlight,
  schemeBaseContrast,
  schemeColors,
  schemeFromLegacy,
  schemeGradient,
} from '../../lib/backgrounds/schemes';
import { BACKGROUND_DEFAULTS, normalizePresets, normalizeSettings, PRESET_SCHEMA } from '../../lib/backgrounds/settings';

describe('color schemes', () => {
  afterEach(() => { setGradientTopFade(DEFAULT_GRADIENT_TOP_FADE); });

  it('defaults to Portal orange, with a grey launcher icon until matching is turned on', () => {
    expect(DEFAULT_SCHEME).toBe('portal');
    expect(SCHEME_IDS).toEqual(['red', 'portal', 'yellow', 'green', 'blue', 'purple', 'grey']);
    expect(DEFAULT_APPEARANCE).toMatchObject({ schemeId: 'portal', brightness: 0.5, motion: true, matchIcon: false, customColor: '#ff7a45' });
    expect(SCHEMES.portal.accent).toBe('#ff7a45');
    expect(SCHEMES.red.accent).toBe('#ff3b3b');
    expect(SCHEMES.yellow.accent).toBe('#ffd24a');
  });

  it('normalizes stored values and maps legacy themes/gradients onto the nearest scheme', () => {
    expect(normalizeAppearance({}).schemeId).toBe('portal');
    expect(normalizeAppearance({}).matchIcon).toBe(false);
    expect(normalizeAppearance({ schemeId: 'green', brightness: 0.8, motion: false, matchIcon: false })).toMatchObject({
      schemeId: 'green', brightness: 0.8, motion: false, matchIcon: false,
    });
    expect(normalizeAppearance({ schemeId: 'neon', brightness: 4 }).schemeId).toBe('portal');
    expect(normalizeAppearance({ schemeId: 'neon', brightness: 4 }).brightness).toBe(1);
    expect(clampBrightness(-2)).toBe(0);
    expect(schemeFromLegacy({ themeId: 'portal' })).toBe('portal');
    expect(schemeFromLegacy({ themeId: 'emberNight' })).toBe('red');
    expect(schemeFromLegacy({ schemeId: 'ember' })).toBe('red');
    expect(schemeFromLegacy({ themeId: 'deepIndigo' })).toBe('purple');
    expect(schemeFromLegacy({ themeId: 'abyssBlue' })).toBe('blue');
    expect(schemeFromLegacy({ themeId: 'cosmicTeal' })).toBe('green');
    expect(schemeFromLegacy({ colorA: '#ff5a1f', colorBack: '#170a05' })).toBe('portal');
    expect(schemeFromLegacy({ colorA: '#9ca3af', colorBack: '#0a0a0c' })).toBe('grey');
    expect(normalizeAppearance({ themeId: 'royalPurple' }).schemeId).toBe('purple');
    expect(normalizeAppearance({ themeId: 'portal', bubbleStyle: 'solid', surface: 'tinted' }).schemeId).toBe('portal');
    expect(normalizeAppearance({ schemeId: 'ember' }).schemeId).toBe('red');
    expect(normalizeAppearance({ matchIcon: true }).matchIcon).toBe(true);
  });

  it('migrates a saved ember look to red and keeps an explicit custom color', () => {
    expect(normalizeAppearance({ schemeId: 'ember' }).schemeId).toBe('red');
    const custom = normalizeAppearance({ schemeId: 'custom', customColor: '#00c2c2' });
    expect(custom.schemeId).toBe('custom');
    expect(custom.customColor).toBe('#00c2c2');
    expect(normalizeAppearance({ schemeId: 'custom', customColor: 'nope' }).customColor).toBe('#ff7a45');
  });

  it('builds a bottom-bright gradient whose colors match the scheme (and the icon)', () => {
    const g = schemeGradient('portal');
    expect(g).toMatchObject({ kind: 'gradient', colorA: SCHEMES.portal.accent, colorB: SCHEMES.portal.mid, colorBack: SCHEMES.portal.base, glowPosition: 'bottom', intensity: 1, motion: true });
    expect(BACKGROUND_DEFAULTS.gradient).toMatchObject({ colorA: SCHEMES.portal.accent, colorB: SCHEMES.portal.mid, colorBack: SCHEMES.portal.base, glowPosition: 'bottom', intensity: 1 });
  });

  it('derives mid and base from a custom highlight with the same logic as the presets, keeping contrast', () => {
    const fromRed = colorsFromHighlight(SCHEMES.red.accent);
    expect(fromRed).toEqual({ accent: SCHEMES.red.accent, mid: SCHEMES.red.mid, base: SCHEMES.red.base });
    const pink = colorsFromHighlight('#ff4d9a');
    expect(pink.accent).toBe('#ff4d9a');
    expect(hueDistance(pink.accent, pink.mid)).toBeLessThan(8);
    expect(hueDistance(pink.accent, pink.base)).toBeLessThan(8);
    expect(schemeColors('custom', 0.5, '#ff4d9a')).toEqual(pink);
    for (const brightness of [0, 0.25, 0.5, 0.75, 1] as const) {
      expect(schemeBaseContrast('custom', brightness, CHROME.muted, '#ffd24a')).toBeGreaterThanOrEqual(4.5);
      expect(schemeBaseContrast('custom', brightness, CHROME.text, '#ffd24a')).toBeGreaterThanOrEqual(4.5);
    }
    const bottom = compositeGradientColor(normalizeSettings({ ...BACKGROUND_DEFAULTS.gradient, ...schemeGradient('custom', 0.5, true, '#ff4d9a') }), 1);
    expect(deltaE00(bottom, '#ff4d9a')).toBeLessThan(2);
  });

  it('maps a custom color to the nearest preset icon, or grey when saturation is low', () => {
    expect(nearestPresetIcon('#ff2020')).toBe('red');
    expect(nearestPresetIcon('#ff7a45')).toBe('portal');
    expect(nearestPresetIcon('#ffe14a')).toBe('yellow');
    expect(nearestPresetIcon('#34d399')).toBe('green');
    expect(nearestPresetIcon('#3b82f6')).toBe('blue');
    expect(nearestPresetIcon('#8f82ff')).toBe('purple');
    expect(nearestPresetIcon('#c8cbd0')).toBe('grey');
    expect(nearestPresetIcon('#888888')).toBe('grey');
    expect(LOW_SATURATION).toBeGreaterThan(0);
    // Off (or a fresh install) always uses the default grey launcher. Portal orange is an alias when matching is on.
    expect(iconAliasFor('portal', false)).toBeNull();
    expect(iconAliasFor('grey', true)).toBeNull();
    expect(iconAliasFor('portal', true)).toBe('portal');
    expect(iconAliasFor('red', true)).toBe('red');
    expect(iconAliasFor('custom', true, '#ff2020')).toBe('red');
    expect(iconAliasFor('custom', true, '#888888')).toBeNull();
    expect(iconAliasFor('custom', false, '#ff2020')).toBeNull();
  });

  it('always uses Grok Bot grey chat surfaces with a brighter rim', () => {
    expect(CHROME).toMatchObject({ fill: '#1f1f1f', border: '#454545', userFill: '#262626', userBorder: '#4a4a4a', text: '#ececec', muted: '#a3a3a3' });
    for (const id of PRESET_SCHEME_IDS) {
      const tokens = resolveThemeTokens(normalizeAppearance({ schemeId: id }));
      expect(tokens.chrome.fill).toBe('#1f1f1f');
      expect(tokens.chrome.border).toBe('#454545');
      expect(tokens.bubble.userBg).toBe('rgba(38, 38, 38, 0.9)');
      expect(tokens.bubble.assistantBg).toBe('rgba(31, 31, 31, 0.9)');
      expect(tokens.bubble.userGradient).toBeNull();
      expect(tokens.bubble.userText).toBe('#ececec');
      expect(tokens.palette.brand).toBe(schemeColors(id).accent);
    }
  });

  it.each(PRESET_SCHEME_IDS.flatMap((id) => [0, 0.25, 0.5, 0.75, 1].map((b) => [id, b] as const)))(
    '%s at brightness %s keeps body and muted text at WCAG AA on the base and on chrome',
    (id, brightness) => {
      expect(schemeBaseContrast(id, brightness, CHROME.text)).toBeGreaterThanOrEqual(4.5);
      expect(schemeBaseContrast(id, brightness, CHROME.muted)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.text), hexToRgb(CHROME.fill))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.muted), hexToRgb(CHROME.fill))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hexToRgb(CHROME.text), hexToRgb(CHROME.userFill))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('migrates saved looks to schema 6 and the nearest scheme', () => {
    expect(PRESET_SCHEMA).toBe(6);
    const [p] = normalizePresets([{
      id: 'old', name: 'Night', schema: 2,
      settings: { kind: 'swirl', colorA: '#6d5cff', colorB: '#1a1446', colorBack: '#0b0a2a', speed: 1, density: 0.5, intensity: 0.5, blur: 0, opacity: 1 },
      appearance: { themeId: 'deepIndigo', skinId: 'glass', uiFont: 'system', codeFont: 'system', textScale: 1, iconPack: 'material' },
    }]);
    expect(p.schema).toBe(6);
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
    const [r] = normalizePresets([{
      id: 'e', name: 'Old ember', schema: 5,
      settings: { ...normalizeSettings({ kind: 'gradient', colorA: '#e05a28' }) },
      appearance: { schemeId: 'ember' as never },
    }]);
    expect(r.appearance?.schemeId).toBe('red');
    expect(r.settings.colorA).toBe(SCHEMES.red.accent);
  });

  it('keeps mid, base and tile the same hue as the icon highlight (grey stays neutral)', () => {
    for (const id of PRESET_SCHEME_IDS) {
      const s = SCHEMES[id];
      expect(s.accent).toBe(s.rim);
      expect(s).toMatchObject(paletteFromHighlight(s.accent));
      if (id === 'grey') continue;
      expect(hueDistance(s.accent, s.mid), id + ' mid').toBeLessThan(8);
      expect(hueDistance(s.accent, s.base), id + ' base').toBeLessThan(8);
      expect(hueDistance(s.accent, s.tile), id + ' tile').toBeLessThan(8);
    }
  });

  it('composites a bottom glow within a small delta-E of the icon highlight', () => {
    for (const id of PRESET_SCHEME_IDS) {
      const bottom = compositeGradientColor(normalizeSettings({ ...BACKGROUND_DEFAULTS.gradient, ...schemeGradient(id) }), 1);
      const dE = deltaE00(bottom, SCHEMES[id].accent);
      expect(dE, `${id} ${bottom} vs ${SCHEMES[id].accent}`).toBeLessThan(2);
    }
  });

  it('defaults to a slight darkening of combined test #4 (fade 0.2 of the way to test #1)', () => {
    expect(DEFAULT_GRADIENT_TOP_FADE).toBe(0.2);
    expect(paletteFromHighlight(SCHEMES.portal.accent, 0).base).toBe('#1f0f08');
    expect(paletteFromHighlight(SCHEMES.portal.accent, 1).base).toBe('#0a0807');
    expect(SCHEMES.portal.base).toBe(paletteFromHighlight(SCHEMES.portal.accent, 0.2).base);
    expect(SCHEMES.portal.base).toBe('#1a0e0a');
  });

  it('keeps the test #4 wash and glow envelopes, so color eases in from the top with no hard band', () => {
    const settings = normalizeSettings({ ...BACKGROUND_DEFAULTS.gradient, ...schemeGradient('portal') });
    const layers = gradientLayers(settings);
    expect(layers.wash.locations).toEqual([0, 0.45, 1]);
    expect(layers.glow.locations).toEqual([0, 0.55, 1]);
    expect(layers.wash.colors[0]).toMatch(/, 0\.000\)$/);
    expect(layers.glow.colors[0]).toMatch(/, 0\.000\)$/);
    // Color is already arriving before 35% — not a flat near-black band.
    const top = luminance(hexToRgb(compositeGradientColor(settings, 0)));
    const beforeLine = luminance(hexToRgb(compositeGradientColor(settings, 0.3)));
    expect(beforeLine).toBeGreaterThan(top);
  });

  it('composites a smooth vertical ramp at every fade strength, including custom colors', () => {
    const fades = [0, 0.1, 0.2, 0.3, 0.4, 1];
    const subjects: Array<{ id: Parameters<typeof schemeGradient>[0]; custom?: string }> = [
      ...PRESET_SCHEME_IDS.map((id) => ({ id })),
      { id: 'custom' as const, custom: '#ff4d9a' },
    ];
    const rows = 844; // device-logical height of the chat screenshots
    const maxJump = 0.02; // relative luminance; a hard edge is many times this
    for (const fade of fades) {
      setGradientTopFade(fade);
      for (const { id, custom } of subjects) {
        const settings = normalizeSettings({ ...BACKGROUND_DEFAULTS.gradient, ...schemeGradient(id, 0.5, true, custom) });
        const accent = id === 'custom' ? '#ff4d9a' : SCHEMES[id].accent;
        expect(deltaE00(compositeGradientColor(settings, 1), accent), `${id}@${fade} bottom`).toBeLessThan(2);
        let prev = luminance(hexToRgb(compositeGradientColor(settings, 0)));
        let maxD = 0;
        for (let y = 1; y < rows; y += 1) {
          const next = luminance(hexToRgb(compositeGradientColor(settings, y / (rows - 1))));
          maxD = Math.max(maxD, Math.abs(next - prev));
          prev = next;
        }
        expect(maxD, `${id}@${fade} max luminance jump ${maxD}`).toBeLessThan(maxJump);
        expect(schemeBaseContrast(id, 0.5, CHROME.muted, custom)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
