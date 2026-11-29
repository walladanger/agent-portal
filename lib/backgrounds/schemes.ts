/**
 * Unified color schemes. Each scheme is one look: a flat BG4 icon whose portal
 * outline is the signature highlight, a matching bottom-bright gradient, and
 * shared Grok Bot grey chat surfaces. Pure module (no RN imports).
 */
import { blend, contrastRatio, hexToRgb } from './color-themes';

export const SCHEME_IDS = ['portal', 'ember', 'blue', 'purple', 'green', 'grey'] as const;
export type SchemeId = (typeof SCHEME_IDS)[number];
export const DEFAULT_SCHEME: SchemeId = 'portal';
export const isSchemeId = (v: unknown): v is SchemeId => typeof v === 'string' && (SCHEME_IDS as readonly string[]).includes(v);

export const DEFAULT_BRIGHTNESS = 0.5;
export const BRIGHTNESS_MIN = 0;
export const BRIGHTNESS_MAX = 1;

/** Always-on chat chrome (Grok Bot greys with a brighter rim so they lift off the glow). */
export const CHROME = {
  fill: '#1f1f1f',
  fillAlt: '#1f1f1f',
  border: '#454545',
  altBorder: '#454545',
  altBorderWidth: 1,
  userFill: '#262626',
  userBorder: '#4a4a4a',
  text: '#ececec',
  muted: '#a3a3a3',
  icon: '#ececec',
  ink: '#1f1f1f',
} as const;

export type SchemeDef = {
  id: SchemeId;
  /** Portal outline and the gradient's bright bottom (the scheme's signature color). */
  accent: string;
  /** Mid wash; a darker shade of the same hue (saturation kept high so it cannot go muddy). */
  mid: string;
  /** Deep top of the gradient. */
  base: string;
  /** Same hex as accent; kept so icon + theme tokens share one name. */
  rim: string;
  /** Flat icon tile, same hue as the highlight. */
  tile: string;
};

/**
 * Colors are shared with scripts/gen-icons-schemes.py (keep them in sync).
 * Designed at brightness 0.5 so the background bottom and the icon outline are the same color.
 */
export const SCHEMES: Record<SchemeId, SchemeDef> = {
  portal: { id: 'portal', accent: '#ff7a45', mid: '#5c2b17', base: '#1f0e08', rim: '#ff7a45', tile: '#2e160c' },
  ember: { id: 'ember', accent: '#e05a28', mid: '#57230f', base: '#1c0b05', rim: '#e05a28', tile: '#2b1108' },
  blue: { id: 'blue', accent: '#7fb0ff', mid: '#133161', base: '#071121', rim: '#7fb0ff', tile: '#0f1b2e' },
  purple: { id: 'purple', accent: '#b4acff', mid: '#241d61', base: '#0d0b24', rim: '#b4acff', tile: '#181533' },
  green: { id: 'green', accent: '#6ee7b7', mid: '#175c40', base: '#081f15', rim: '#6ee7b7', tile: '#112e22' },
  grey: { id: 'grey', accent: '#d5d8de', mid: '#363738', base: '#161617', rim: '#d5d8de', tile: '#272829' },
};

export function clampBrightness(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : DEFAULT_BRIGHTNESS;
  return Math.round(Math.min(BRIGHTNESS_MAX, Math.max(BRIGHTNESS_MIN, n)) * 100) / 100;
}

const hex = (rgb: [number, number, number]) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Brightness 0.5 = the designed colors; lower deepens toward black, higher lifts mid/base toward the accent. */
export function schemeColors(id: SchemeId, brightness = DEFAULT_BRIGHTNESS): { accent: string; mid: string; base: string } {
  const s = SCHEMES[id];
  const t = clampBrightness(brightness);
  const accent = hexToRgb(s.accent);
  const mid = hexToRgb(s.mid);
  const base = hexToRgb(s.base);
  if (t === DEFAULT_BRIGHTNESS) return { accent: s.accent, mid: s.mid, base: s.base };
  if (t < DEFAULT_BRIGHTNESS) {
    const k = t / DEFAULT_BRIGHTNESS; // 0..1
    return {
      accent: hex(blend(accent, 0.55 + 0.45 * k, [0, 0, 0])),
      mid: hex(blend(mid, 0.4 + 0.6 * k, [0, 0, 0])),
      base: hex(blend(base, 0.35 + 0.65 * k, [0, 0, 0])),
    };
  }
  const k = (t - DEFAULT_BRIGHTNESS) / (1 - DEFAULT_BRIGHTNESS); // 0..1
  return {
    accent: s.accent,
    mid: hex(ensureContrast(blend(accent, 0.28 * k, mid), CHROME.muted)),
    base: hex(ensureContrast(blend(accent, 0.22 * k, base), CHROME.muted)),
  };
}

/** Mix a color back toward black just enough that `text` stays at 4.5:1. */
function ensureContrast(rgb: [number, number, number], text: string, min = 4.5): [number, number, number] {
  if (contrastRatio(hexToRgb(text), rgb) >= min) return rgb;
  let lo = 0, hi = 1, best: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 12; i += 1) {
    const m = (lo + hi) / 2;
    const c = blend(rgb, m, [0, 0, 0]);
    if (contrastRatio(hexToRgb(text), c) >= min) { best = c; hi = m; } else lo = m;
  }
  return best;
}

export function schemeGradient(id: SchemeId, brightness = DEFAULT_BRIGHTNESS, motion = true) {
  const c = schemeColors(id, brightness);
  return {
    kind: 'gradient' as const,
    colorA: c.accent,
    colorB: c.mid,
    colorBack: c.base,
    speed: 1,
    density: 0.5,
    // Intensity 1 makes the bottom glow an opaque highlight, so it matches the icon outline.
    intensity: 1,
    blur: 0,
    opacity: 1,
    glowPosition: 'bottom' as const,
    motion,
    motionAmount: 0.35,
  };
}

export function schemeBaseContrast(id: SchemeId, brightness = DEFAULT_BRIGHTNESS, text: string = CHROME.text): number {
  return contrastRatio(hexToRgb(text), hexToRgb(schemeColors(id, brightness).base));
}

/** Map a legacy color theme or gradient combo onto the nearest new scheme. */
export function schemeFromLegacy(input: { themeId?: unknown; colorA?: unknown; colorB?: unknown; colorBack?: unknown; kind?: unknown }): SchemeId {
  const theme = typeof input.themeId === 'string' ? input.themeId : '';
  const a = typeof input.colorA === 'string' ? input.colorA.toLowerCase() : '';
  const back = typeof input.colorBack === 'string' ? input.colorBack.toLowerCase() : '';
  const hit = (hexes: string[]) => hexes.some((h) => a === h || back === h);
  if (theme === 'portal' || hit(['#ff5a1f', '#ff7a45', '#170a05', '#3d1a0b', '#f6e3cf', '#f6f1ea', '#150b07', '#4a2412', '#1a0c08', '#4a1f0e', '#1f0e08', '#5c2b17'])) return 'portal';
  if (theme === 'emberNight' || hit(['#c2410c', '#e05a28', '#0d0503', '#2b0f06', '#ffa07a', '#b3401f', '#fbbf24', '#140a06', '#3a1408', '#140805'])) return 'ember';
  if (theme === 'abyssBlue' || hit(['#3b82f6', '#7fb0ff', '#040d20', '#60a5fa', '#040918', '#0a1a38', '#22d3ee', '#03141a', '#0c1f45', '#071121'])) return 'blue';
  if (theme === 'cosmicTeal' || hit(['#34d399', '#5fe3d2', '#6ee7b7', '#05140c', '#0d2a18', '#031514', '#081f15'])) return 'green';
  if (theme === 'nebulaMagenta' || theme === 'deepIndigo' || theme === 'midnightViolet' || theme === 'royalPurple'
    || hit(['#6d5cff', '#8f82ff', '#b4acff', '#0b0a2a', '#1a1446', '#b28cff', '#0d0720', '#d39bff', '#130624', '#f472b6', '#f0abfc', '#241d61', '#0d0b24'])) return 'purple';
  if (theme === 'monoGraphite' || hit(['#9ca3af', '#0a0a0c', '#1a1a20', '#c8cbd0', '#d5d8de', '#121214'])) return 'grey';
  // Kind-only or unknown: Portal is the new default (not indigo).
  return DEFAULT_SCHEME;
}

export const LEGACY_THEME_TO_SCHEME: Record<string, SchemeId> = {
  deepIndigo: 'purple',
  midnightViolet: 'purple',
  royalPurple: 'purple',
  abyssBlue: 'blue',
  nebulaMagenta: 'purple',
  cosmicTeal: 'green',
  emberNight: 'ember',
  portal: 'portal',
};
