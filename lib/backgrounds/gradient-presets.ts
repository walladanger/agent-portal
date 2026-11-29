/**
 * Still "soft glow" gradients: a deep dark base with a smooth highlight from a
 * corner or the bottom edge. Cheap to render (LinearGradient only). Pure module.
 */
import { hueShift } from './color-math';
import { contrastRatio, hexToRgb } from './color-themes';
import { normalizeSettings, type BackgroundSettings } from './settings';

export type GradientCombo = {
  id: string;
  colorBack: string;
  colorMid: string;
  highlight: string;
};

/** Same style as the current default backdrop (navy fading to an indigo glow). */
export const GRADIENT_COMBOS: GradientCombo[] = [
  { id: 'indigo', colorBack: '#0b0a2a', colorMid: '#1a1446', highlight: '#6d5cff' },
  // Portal family, from the Portal 6 icon (off-white portal on #ff5a1f): espresso / burnt-orange bases.
  { id: 'portal', colorBack: '#170a05', colorMid: '#3d1a0b', highlight: '#ff5a1f' },
  { id: 'portalEmber', colorBack: '#0d0503', colorMid: '#2b0f06', highlight: '#c2410c' },
  { id: 'portalCream', colorBack: '#150b07', colorMid: '#4a2412', highlight: '#f6e3cf' },
  { id: 'violetRose', colorBack: '#120815', colorMid: '#2a1230', highlight: '#f472b6' },
  { id: 'tealOcean', colorBack: '#03141a', colorMid: '#0a2a36', highlight: '#22d3ee' },
  { id: 'emerald', colorBack: '#05140c', colorMid: '#0d2a18', highlight: '#34d399' },
  { id: 'emberAmber', colorBack: '#140a06', colorMid: '#2a160c', highlight: '#fbbf24' },
  { id: 'crimson', colorBack: '#14060a', colorMid: '#2a0c16', highlight: '#f43f5e' },
  { id: 'midnightBlue', colorBack: '#040918', colorMid: '#0a1a38', highlight: '#60a5fa' },
  { id: 'monoGraphite', colorBack: '#0a0a0c', colorMid: '#1a1a20', highlight: '#9ca3af' },
];

/** Accent swatches for the Highlight control (the glow color, independent of the combo). */
export const HIGHLIGHT_SWATCHES = [
  '#6d5cff', '#a78bfa', '#f472b6', '#22d3ee',
  '#34d399', '#fbbf24', '#fb923c', '#f43f5e',
  '#60a5fa', '#c4c4cc', '#ff5a1f', '#f6f1ea',
] as const;

export function applyGradientCombo(current: BackgroundSettings, combo: GradientCombo): BackgroundSettings {
  return normalizeSettings({
    ...current,
    kind: 'gradient',
    colorA: combo.highlight,
    colorB: combo.colorMid,
    colorBack: combo.colorBack,
  });
}

export function matchGradientCombo(settings: Pick<BackgroundSettings, 'kind' | 'colorA' | 'colorB' | 'colorBack'>): GradientCombo | undefined {
  if (settings.kind !== 'gradient') return undefined;
  const key = (s: string) => s.toLowerCase();
  return GRADIENT_COMBOS.find((c) =>
    key(c.highlight) === key(settings.colorA) && key(c.colorMid) === key(settings.colorB) && key(c.colorBack) === key(settings.colorBack));
}

export type GlowAnchor = { start: { x: number; y: number }; end: { x: number; y: number } };

/** Linear-gradient direction for a glow that gathers at the named edge or corner. */
export function glowAnchor(position: BackgroundSettings['glowPosition']): GlowAnchor {
  if (position === 'bottom') return { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };
  if (position === 'topLeft') return { start: { x: 0.9, y: 0.95 }, end: { x: 0, y: 0 } };
  return { start: { x: 0.12, y: 0 }, end: { x: 1, y: 1 } };
}

export function hexAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * Two stacked linear gradients that recreate the soft-glow look: a mid-tone wash
 * plus a tighter highlight, both fading out of the deep base. `intensity` 0.5 is
 * the default softness; 0 is almost a flat base, 1 is a richer but still dark glow.
 */
export function gradientLayers(settings: BackgroundSettings): {
  base: string;
  wash: { colors: [string, string, string]; locations: [number, number, number] } & GlowAnchor;
  glow: { colors: [string, string, string]; locations: [number, number, number] } & GlowAnchor;
  veil: string;
} {
  const { start, end } = glowAnchor(settings.glowPosition);
  const k = 0.4 + 0.6 * settings.intensity;
  const mid = settings.colorB;
  const highlight = settings.colorA;
  return {
    base: settings.colorBack,
    wash: {
      colors: [hexAlpha(mid, 0), hexAlpha(mid, 0.38 * k), hexAlpha(mid, 0.72 * k)],
      locations: [0, 0.5, 1],
      start, end,
    },
    glow: {
      colors: [hexAlpha(highlight, 0), hexAlpha(highlight, 0.12 * k), hexAlpha(highlight, 0.55 * k)],
      locations: [0, 0.48, 1],
      start, end,
    },
    // Slight base-colored veil keeps glass panels readable on brighter highlights.
    veil: hexAlpha(settings.colorBack, 0.16 + 0.08 * (1 - settings.intensity)),
  };
}

/** WCAG contrast of default UI text against the deep base. The veil is the same hue as colorBack, so it does not change this ratio. */
export function gradientBaseContrast(combo: GradientCombo, text = '#ece9ff'): number {
  return contrastRatio(hexToRgb(text), hexToRgb(combo.colorBack));
}

/**
 * Subtle motion for still gradients. The glow layers are rendered once; the UI thread only
 * translates them by a few percent and crossfades to a pre-rendered hue-shifted copy.
 * amount 0 = ~3% over 40 s, 1 = ~8% over 20 s. Never touches LinearGradient props per frame.
 */
export function gradientDrift(settings: Pick<BackgroundSettings, 'motionAmount' | 'colorA'>): {
  periodMs: number;
  shift: number;
  crossfade: number;
  altHighlight: string;
} {
  const a = Math.max(0, Math.min(1, settings.motionAmount));
  return {
    periodMs: Math.round(40000 - 20000 * a),
    shift: 0.03 + 0.05 * a,
    crossfade: 0.25 + 0.45 * a,
    altHighlight: hueShift(settings.colorA, 14 + 10 * a, 0),
  };
}
