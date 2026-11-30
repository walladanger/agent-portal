/**
 * Unified color schemes. Each preset is one look: a flat BG4 icon whose portal
 * outline is the signature highlight, a matching bottom-bright gradient, and
 * shared Grok Bot grey chat surfaces. Custom colors use the same derivation.
 * Pure module (no RN imports).
 */
import { hueDistance, hexToHsv, hsvToHex, parseHex } from './color-math';
import { blend, contrastRatio, hexToRgb } from './color-themes';
import { clampGradientTopFade, lerp, resolveGradientTopFade } from './gradient-top-fade';

/** Built-in swatches shown in Settings > Appearance (Orange / Portal is the default scheme). */
export const PRESET_SCHEME_IDS = ['red', 'portal', 'yellow', 'green', 'blue', 'purple', 'grey'] as const;
export type PresetSchemeId = (typeof PRESET_SCHEME_IDS)[number];
/** Preset ids plus `custom` (a user-picked highlight). */
export const SCHEME_IDS = PRESET_SCHEME_IDS;
export type SchemeId = PresetSchemeId | 'custom';
export const DEFAULT_SCHEME: PresetSchemeId = 'portal';
export const isPresetSchemeId = (v: unknown): v is PresetSchemeId => typeof v === 'string' && (PRESET_SCHEME_IDS as readonly string[]).includes(v);
export const isSchemeId = (v: unknown): v is SchemeId => isPresetSchemeId(v) || v === 'custom';

export const DEFAULT_BRIGHTNESS = 0.5;
export const BRIGHTNESS_MIN = 0;
export const BRIGHTNESS_MAX = 1;
/** Below this saturation a custom color uses the grey (neutral) icon. */
export const LOW_SATURATION = 0.12;
/** Fallback highlight (Portal orange) when a custom hex is missing or invalid. */
export const DEFAULT_CUSTOM_COLOR = '#ff7a45';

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
  id: PresetSchemeId;
  /** Portal outline and the gradient's bright bottom (the scheme's signature color). */
  accent: string;
  /** Mid wash; a darker shade of the same hue (saturation kept high so it cannot go muddy). */
  mid: string;
  /** Top of the gradient; darkness follows GRADIENT_TOP_FADE. */
  base: string;
  /** Same hex as accent; kept so icon + theme tokens share one name. */
  rim: string;
  /** Flat icon tile, same hue as the highlight. */
  tile: string;
};

const ACCENTS: Record<PresetSchemeId, string> = {
  red: '#ff3b3b',
  portal: '#ff7a45',
  yellow: '#ffd24a',
  green: '#6ee7b7',
  blue: '#7fb0ff',
  purple: '#b4acff',
  grey: '#d5d8de',
};

/**
 * Mid, base and tile from a highlight, shared by presets and the custom picker.
 * Colors must stay in sync with scripts/gen-icons-schemes.py.
 */
export function paletteFromHighlight(highlight: string, fade = resolveGradientTopFade()): Omit<SchemeDef, 'id'> {
  const accent = parseHex(highlight) ?? DEFAULT_CUSTOM_COLOR;
  const [h, s] = hexToHsv(accent);
  const low = s < LOW_SATURATION;
  const midS = low ? Math.min(s, 0.06) : Math.max(s, 0.72);
  const tileS = low ? Math.min(s, 0.06) : Math.max(s, 0.61);
  const midV = low ? 0.22 : 0.36;
  const tileV = low ? 0.16 : 0.18;
  // 0 = combined test #4 base; 1 = test #1 near-black base. Mid/tile stay put (icons).
  const t = clampGradientTopFade(fade);
  const baseS = lerp(midS, low ? Math.min(s, 0.05) : 0.28, t);
  const baseV = lerp(low ? 0.09 : 0.12, 0.039, t);
  return {
    accent,
    mid: hsvToHex(h, midS, midV),
    base: hsvToHex(h, baseS, baseV),
    rim: accent,
    tile: hsvToHex(h, tileS, tileV),
  };
}

export const SCHEMES: Record<PresetSchemeId, SchemeDef> = Object.fromEntries(
  PRESET_SCHEME_IDS.map((id) => [id, { id, ...paletteFromHighlight(ACCENTS[id]) }]),
) as Record<PresetSchemeId, SchemeDef>;

export function clampBrightness(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : DEFAULT_BRIGHTNESS;
  return Math.round(Math.min(BRIGHTNESS_MAX, Math.max(BRIGHTNESS_MIN, n)) * 100) / 100;
}

const hex = (rgb: [number, number, number]) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Mix a color back toward black just enough that `text` stays at 4.5:1. */
export function ensureContrast(rgb: [number, number, number], text: string, min = 4.5): [number, number, number] {
  if (contrastRatio(hexToRgb(text), rgb) >= min) return rgb;
  let lo = 0, hi = 1, best: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 12; i += 1) {
    const m = (lo + hi) / 2;
    const c = blend(rgb, m, [0, 0, 0]);
    if (contrastRatio(hexToRgb(text), c) >= min) { best = c; hi = m; } else lo = m;
  }
  return best;
}

/** Brightness 0.5 = the designed colors; lower deepens toward black, higher lifts mid/base toward the accent. */
export function colorsFromHighlight(highlight: string, brightness = DEFAULT_BRIGHTNESS): { accent: string; mid: string; base: string } {
  const s = paletteFromHighlight(highlight);
  const t = clampBrightness(brightness);
  const accent = hexToRgb(s.accent);
  const mid = hexToRgb(s.mid);
  const base = hexToRgb(s.base);
  if (t === DEFAULT_BRIGHTNESS) return { accent: s.accent, mid: s.mid, base: s.base };
  if (t < DEFAULT_BRIGHTNESS) {
    const k = t / DEFAULT_BRIGHTNESS;
    return {
      accent: hex(blend(accent, 0.55 + 0.45 * k, [0, 0, 0])),
      mid: hex(blend(mid, 0.4 + 0.6 * k, [0, 0, 0])),
      base: hex(blend(base, 0.35 + 0.65 * k, [0, 0, 0])),
    };
  }
  const k = (t - DEFAULT_BRIGHTNESS) / (1 - DEFAULT_BRIGHTNESS);
  return {
    accent: s.accent,
    mid: hex(ensureContrast(blend(accent, 0.28 * k, mid), CHROME.muted)),
    base: hex(ensureContrast(blend(accent, 0.22 * k, base), CHROME.muted)),
  };
}

export function schemeHighlight(id: SchemeId, customColor?: string): string {
  if (id === 'custom') return parseHex(customColor ?? '') ?? DEFAULT_CUSTOM_COLOR;
  return SCHEMES[id].accent;
}

export function schemeColors(id: SchemeId, brightness = DEFAULT_BRIGHTNESS, customColor?: string): { accent: string; mid: string; base: string } {
  return colorsFromHighlight(schemeHighlight(id, customColor), brightness);
}

export function schemeGradient(id: SchemeId, brightness = DEFAULT_BRIGHTNESS, motion = true, customColor?: string) {
  const c = schemeColors(id, brightness, customColor);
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

export function schemeBaseContrast(id: SchemeId, brightness = DEFAULT_BRIGHTNESS, text: string = CHROME.text, customColor?: string): number {
  return contrastRatio(hexToRgb(text), hexToRgb(schemeColors(id, brightness, customColor).base));
}

/**
 * The home-screen icon cannot be generated at runtime, so a custom color uses
 * the nearest preset (grey when the color is nearly desaturated).
 */
export function nearestPresetIcon(hexColor: string): PresetSchemeId {
  const accent = parseHex(hexColor) ?? DEFAULT_CUSTOM_COLOR;
  const [, s] = hexToHsv(accent);
  if (s < LOW_SATURATION) return 'grey';
  let best: PresetSchemeId = 'portal';
  let bestD = Infinity;
  for (const id of PRESET_SCHEME_IDS) {
    if (id === 'grey') continue;
    const d = hueDistance(accent, SCHEMES[id].accent);
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}

/**
 * Activity-alias name to enable, or `null` to reset to the default (grey) launcher icon.
 * The default icon is the flat grey BG4; Portal orange is an alias used only when matching is on.
 */
export function iconAliasFor(schemeId: SchemeId, match: boolean, customColor?: string): PresetSchemeId | null {
  if (!match) return null;
  const id = schemeId === 'custom' ? nearestPresetIcon(customColor ?? DEFAULT_CUSTOM_COLOR) : schemeId;
  return id === 'grey' ? null : id;
}

const LEGACY_SCHEME_IDS: Record<string, SchemeId> = { ember: 'red' };

/** Map a legacy color theme, scheme id, or gradient combo onto the nearest new scheme. */
export function schemeFromLegacy(input: { themeId?: unknown; schemeId?: unknown; colorA?: unknown; colorB?: unknown; colorBack?: unknown; kind?: unknown }): SchemeId {
  const rawId = typeof input.schemeId === 'string' ? input.schemeId : '';
  if (rawId === 'ember' || rawId === 'emberNight') return 'red';
  if (isSchemeId(rawId)) return rawId;
  const theme = typeof input.themeId === 'string' ? input.themeId : '';
  const a = typeof input.colorA === 'string' ? input.colorA.toLowerCase() : '';
  const back = typeof input.colorBack === 'string' ? input.colorBack.toLowerCase() : '';
  const hit = (hexes: string[]) => hexes.some((h) => a === h || back === h);
  if (theme === 'portal' || hit(['#ff5a1f', '#ff7a45', '#170a05', '#3d1a0b', '#f6e3cf', '#f6f1ea', '#150b07', '#4a2412', '#1a0c08', '#4a1f0e', '#1f0e08', '#5c2b17', '#5c2c19', '#1f0f08'])) return 'portal';
  if (theme === 'emberNight' || hit(['#c2410c', '#e05a28', '#ff3b3b', '#0d0503', '#2b0f06', '#ffa07a', '#b3401f', '#140a06', '#3a1408', '#140805'])) return 'red';
  if (hit(['#fbbf24', '#ffd24a', '#ffcc33', '#ffd400'])) return 'yellow';
  if (theme === 'abyssBlue' || hit(['#3b82f6', '#7fb0ff', '#040d20', '#60a5fa', '#040918', '#0a1a38', '#22d3ee', '#03141a', '#0c1f45', '#071121'])) return 'blue';
  if (theme === 'cosmicTeal' || hit(['#34d399', '#5fe3d2', '#6ee7b7', '#05140c', '#0d2a18', '#031514', '#081f15'])) return 'green';
  if (theme === 'nebulaMagenta' || theme === 'deepIndigo' || theme === 'midnightViolet' || theme === 'royalPurple'
    || hit(['#6d5cff', '#8f82ff', '#b4acff', '#0b0a2a', '#1a1446', '#b28cff', '#0d0720', '#d39bff', '#130624', '#f472b6', '#f0abfc', '#241d61', '#0d0b24'])) return 'purple';
  if (theme === 'monoGraphite' || hit(['#9ca3af', '#0a0a0c', '#1a1a20', '#c8cbd0', '#d5d8de', '#121214'])) return 'grey';
  return DEFAULT_SCHEME;
}

export const LEGACY_THEME_TO_SCHEME: Record<string, SchemeId> = {
  deepIndigo: 'purple',
  midnightViolet: 'purple',
  royalPurple: 'purple',
  abyssBlue: 'blue',
  nebulaMagenta: 'purple',
  cosmicTeal: 'green',
  emberNight: 'red',
  ember: 'red',
  portal: 'portal',
  ...LEGACY_SCHEME_IDS,
};
