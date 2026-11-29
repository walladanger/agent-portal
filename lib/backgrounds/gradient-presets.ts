/**
 * Still "soft glow" gradients: a deep dark base with a smooth highlight from a
 * corner or the bottom edge. Cheap to render (LinearGradient only). Pure module.
 */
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
  '#60a5fa', '#c4c4cc',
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
