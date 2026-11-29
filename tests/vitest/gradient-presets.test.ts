import { describe, expect, it } from 'vitest';

import { contrastRatio, hexToRgb } from '../../lib/backgrounds/color-themes';
import {
  applyGradientCombo,
  GRADIENT_COMBOS,
  gradientBaseContrast,
  gradientDrift,
  gradientLayers,
  glowAnchor,
  hexAlpha,
  HIGHLIGHT_SWATCHES,
  matchGradientCombo,
} from '../../lib/backgrounds/gradient-presets';
import { BACKGROUND_DEFAULTS, normalizeSettings } from '../../lib/backgrounds/settings';

const TEXT = '#ece9ff';

describe('gradient combos', () => {
  it('offers the named soft-glow combinations (incl. the Portal family)', () => {
    expect(GRADIENT_COMBOS.map((c) => c.id)).toEqual([
      'indigo', 'portal', 'portalEmber', 'portalCream', 'violetRose', 'tealOcean', 'emerald', 'emberAmber', 'crimson', 'midnightBlue', 'monoGraphite',
    ]);
  });

  it("keeps the portal combo colors in the catalog", () => {
    const portal = GRADIENT_COMBOS.find((c) => c.id === 'portal')!;
    expect(portal.highlight).toBe('#ff5a1f');
    expect(BACKGROUND_DEFAULTS.gradient.colorA).toBe('#ff7a45');
    expect(BACKGROUND_DEFAULTS.gradient.glowPosition).toBe('bottom');
  });

  it('keeps default UI text readable on every combo base (WCAG AAA vs the deep base)', () => {
    for (const combo of GRADIENT_COMBOS) {
      const ratio = gradientBaseContrast(combo, TEXT);
      expect(ratio).toBe(contrastRatio(hexToRgb(TEXT), hexToRgb(combo.colorBack)));
      expect(ratio, combo.id).toBeGreaterThanOrEqual(7);
    }
  });

  it('applies a combo as a still gradient without rewriting glow position or intensity', () => {
    const current = normalizeSettings({
      kind: 'paths',
      colorA: '#ffffff',
      glowPosition: 'topLeft',
      intensity: 0.8,
    });
    const teal = GRADIENT_COMBOS.find((c) => c.id === 'tealOcean')!;
    const next = applyGradientCombo(current, teal);
    expect(next.kind).toBe('gradient');
    expect(next.colorA).toBe(teal.highlight);
    expect(next.colorB).toBe(teal.colorMid);
    expect(next.colorBack).toBe(teal.colorBack);
    expect(next.glowPosition).toBe('topLeft');
    expect(next.intensity).toBe(0.8);
    expect(matchGradientCombo(next)?.id).toBe('tealOcean');
  });

  it('matches a combo only when kind and all three colors agree', () => {
    const def = BACKGROUND_DEFAULTS.gradient;
    expect(BACKGROUND_DEFAULTS.gradient.colorA).toBe('#ff7a45'); expect(matchGradientCombo({ ...def, colorA: '#6d5cff', colorB: '#1a1446', colorBack: '#0b0a2a' })?.id).toBe('indigo');
    expect(matchGradientCombo({ ...def, colorA: '#f43f5e' })).toBeUndefined();
    expect(matchGradientCombo({ ...def, kind: 'liquid' })).toBeUndefined();
  });
});

describe('highlight geometry and layers', () => {
  it('anchors the glow at bottom-right, bottom, or top-left', () => {
    expect(glowAnchor('bottomRight')).toEqual({ start: { x: 0.12, y: 0 }, end: { x: 1, y: 1 } });
    expect(glowAnchor('bottom')).toEqual({ start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } });
    expect(glowAnchor('topLeft')).toEqual({ start: { x: 0.9, y: 0.95 }, end: { x: 0, y: 0 } });
    expect(glowAnchor(undefined as never)).toEqual(glowAnchor('bottomRight'));
  });

  it('builds cheap linear layers whose intensity scales the glow, not the base', () => {
    const settings = normalizeSettings({ kind: 'gradient', intensity: 0.5, glowPosition: 'bottom' });
    const mid = gradientLayers(settings);
    expect(mid.base).toBe(settings.colorBack);
    expect(mid.wash.start).toEqual({ x: 0.5, y: 0 });
    expect(mid.glow.end).toEqual({ x: 0.5, y: 1 });
    expect(mid.wash.colors[0]).toBe(hexAlpha(settings.colorB, 0));
    expect(mid.glow.colors[0]).toBe(hexAlpha(settings.colorA, 0));

    const flat = gradientLayers({ ...settings, intensity: 0 });
    const rich = gradientLayers({ ...settings, intensity: 1 });
    const alpha = (rgba: string) => Number(rgba.slice(rgba.lastIndexOf(',') + 1, -1));
    expect(alpha(flat.glow.colors[flat.glow.colors.length - 1])).toBeLessThan(alpha(mid.glow.colors[mid.glow.colors.length - 1]));
    expect(alpha(mid.glow.colors[mid.glow.colors.length - 1])).toBeLessThan(alpha(rich.glow.colors[rich.glow.colors.length - 1]));
    expect(alpha(flat.veil)).toBeGreaterThan(alpha(rich.veil));
  });

  it('exposes a highlight palette of valid hex accents', () => {
    expect(HIGHLIGHT_SWATCHES).toHaveLength(12);
    expect(HIGHLIGHT_SWATCHES).toContain('#ff5a1f');
    expect(HIGHLIGHT_SWATCHES).toContain('#6d5cff');
    for (const hex of HIGHLIGHT_SWATCHES) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('subtle gradient motion', () => {
  it('defaults on with a slight, slow drift and normalizes stored values', () => {
    const def = normalizeSettings({ kind: 'gradient' });
    expect(def.motion).toBe(true);
    expect(def.motionAmount).toBe(0.35);
    expect(normalizeSettings({ kind: 'gradient', motion: false }).motion).toBe(false);
    expect(normalizeSettings({ kind: 'gradient', motion: 'yes' as never }).motion).toBe(true);
    expect(normalizeSettings({ kind: 'gradient', motionAmount: 4 }).motionAmount).toBe(1);
  });

  it('stays within a few percent over a 20-40 s loop', () => {
    const calm = gradientDrift({ motionAmount: 0, colorA: '#6d5cff' });
    const most = gradientDrift({ motionAmount: 1, colorA: '#6d5cff' });
    expect(calm.periodMs).toBe(40000);
    expect(most.periodMs).toBe(20000);
    expect(calm.shift).toBeCloseTo(0.03, 5);
    expect(most.shift).toBeLessThanOrEqual(0.08);
    // The glow layer is oversized by 10% per side, so the drift never shows an edge.
    expect(most.shift).toBeLessThan(0.1);
    expect(most.crossfade).toBeLessThanOrEqual(0.7);
    expect(calm.altHighlight).toMatch(/^#[0-9a-f]{6}$/);
    expect(calm.altHighlight).not.toBe('#6d5cff');
  });
});
