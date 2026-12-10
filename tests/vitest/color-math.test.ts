import { describe, expect, it } from 'vitest';

import { deltaE00, hexToHsl, hexToHsv, hueDistance, invertHex, mixHex } from '../../lib/backgrounds/color-math';
import { hexToRgb } from '../../lib/backgrounds/color-themes';

/**
 * Persistence is untrusted: a malformed hex must degrade to black instead of
 * NaN-poisoning the values that reach native views (Skia canvas, orb layer).
 */
describe('color math hardening', () => {
  const bad = ['', '#', '#12', '#gggggg', '#ff7a45ff', undefined, null, 123] as unknown[];

  it.each(bad)('hexToHsv survives %o', (value) => {
    const hsv = hexToHsv(value as string);
    expect(hsv).toHaveLength(3);
    for (const n of hsv) expect(Number.isFinite(n)).toBe(true);
  });

  it.each(bad)('hexToHsl survives %o', (value) => {
    const hsl = hexToHsl(value as string);
    for (const n of hsl) expect(Number.isFinite(n)).toBe(true);
  });

  it.each(bad)('hexToRgb survives %o', (value) => {
    expect(hexToRgb(value as string)).toEqual([0, 0, 0]);
  });

  it.each(bad)('mixHex survives %o', (value) => {
    expect(mixHex(value as string, '#ff7a45', 0.5)).toMatch(/^#[0-9a-f]{6}$/);
    expect(mixHex('#ff7a45', value as string, 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(bad)('invertHex survives %o', (value) => {
    expect(invertHex(value as string, 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(bad)('hueDistance survives %o', (value) => {
    expect(Number.isFinite(hueDistance(value as string, '#ff7a45'))).toBe(true);
  });

  it.each(bad)('deltaE00 survives %o', (value) => {
    expect(Number.isFinite(deltaE00(value as string, '#ff7a45'))).toBe(true);
  });

  it('still round-trips valid colors', () => {
    expect(hexToHsv('#ff7a45')).toEqual(hexToHsv('#FF7A45'));
    expect(hueDistance('#ff7a45', '#ff7a45')).toBe(0);
    expect(deltaE00('#ff7a45', '#ff7a45')).toBe(0);
  });
});