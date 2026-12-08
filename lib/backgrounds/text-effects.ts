/**
 * Text & fonts effects (pure). Settings live in AppearanceSettings.text; `resolveTextEffects` turns them
 * into an RN `filter` chain (drop shadows: Android 12+, no-op elsewhere) plus colors, used by both the
 * settings preview and the real chat transcript.
 */
import { mixHex } from './color-math';

export type ShadowMode = 'black' | 'surface';
/** Effects that can be switched off with the small circle toggle without losing the stored amount. */
export type TextEffectMuteKey = 'shadow' | 'outline' | 'glow' | 'gradient' | 'emboss';
export type TextEffects = {
  /** Text color override; null = the theme's text color. */
  color: string | null;
  /** Shadow amount 0..1. */
  shadow: number;
  /** Shadow color: plain black, or a darker shade of the surface behind the text. */
  shadowMode: ShadowMode;
  outlineColor: string;
  /** Outline thickness in px, 0..3. */
  outline: number;
  /** Effect mixes 0..1. */
  glow: number;
  gradient: number;
  emboss: number;
  /** Off switches: a muted effect resolves to 0 even while its stored amount stays. */
  muted: Record<TextEffectMuteKey, boolean>;
};

export const OUTLINE_MAX = 3;
export const DEFAULT_TEXT_EFFECTS: TextEffects = { color: null, shadow: 0, shadowMode: 'black', outlineColor: '#000000', outline: 0, glow: 0, gradient: 0, emboss: 0, muted: { shadow: false, outline: false, glow: false, gradient: false, emboss: false } };

const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const n01 = (v: unknown, max = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v)) * 100) / 100 : 0);

export function normalizeTextEffects(input: unknown): TextEffects {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<TextEffects>;
  return {
    color: isColor(raw.color) ? raw.color : null,
    shadow: n01(raw.shadow),
    shadowMode: raw.shadowMode === 'surface' ? 'surface' : 'black',
    outlineColor: isColor(raw.outlineColor) ? raw.outlineColor : DEFAULT_TEXT_EFFECTS.outlineColor,
    outline: n01(raw.outline, OUTLINE_MAX),
    glow: n01(raw.glow),
    gradient: n01(raw.gradient),
    emboss: n01(raw.emboss),
    muted: {
      shadow: raw.muted?.shadow === true,
      outline: raw.muted?.outline === true,
      glow: raw.muted?.glow === true,
      gradient: raw.muted?.gradient === true,
      emboss: raw.muted?.emboss === true,
    },
  };
}

export type DropShadow = { dropShadow: { offsetX: number; offsetY: number; standardDeviation: number; color: string } };
export type ResolvedText = {
  color: string;
  /** Heading / strong / link colors: the gradient effect sweeps from the text color toward the accent. */
  headingColor: string;
  strongColor: string;
  /** Per-position color for true gradient text in plain RN Text (0 = start, 1 = end). */
  colorAt: (t: number) => string;
  filter: DropShadow[];
};

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(a * 100) / 100})`;
};

export function resolveTextEffects(fx: TextEffects, theme: { text: string; surface: string; accent: string }): ResolvedText {
  const color = fx.color ?? theme.text;
  // A muted effect contributes nothing even though its stored amount is kept.
  const live = (key: TextEffectMuteKey, value: number) => (fx.muted?.[key] ? 0 : value);
  const outline = live('outline', fx.outline);
  const emboss = live('emboss', fx.emboss);
  const shadow = live('shadow', fx.shadow);
  const glow = live('glow', fx.glow);
  const g = live('gradient', fx.gradient);
  const filter: DropShadow[] = [];
  const ds = (offsetX: number, offsetY: number, standardDeviation: number, c: string): DropShadow => ({ dropShadow: { offsetX, offsetY, standardDeviation, color: c } });
  if (outline > 0) {
    const t = outline;
    filter.push(ds(t, 0, 0, fx.outlineColor), ds(-t, 0, 0, fx.outlineColor), ds(0, t, 0, fx.outlineColor), ds(0, -t, 0, fx.outlineColor));
  }
  if (emboss > 0) filter.push(ds(-1, -1, 0.3, rgba('#ffffff', 0.55 * emboss)), ds(1, 1, 0.6, rgba('#000000', 0.7 * emboss)));
  if (shadow > 0) {
    const base = fx.shadowMode === 'surface' ? mixHex(theme.surface, '#000000', 0.6) : '#000000';
    const o = 1 + 2.5 * shadow;
    filter.push(ds(o, o, 1 + 3 * shadow, rgba(base, 0.35 + 0.55 * shadow)));
  }
  if (glow > 0) filter.push(ds(0, 0, 2 + 6 * glow, rgba(mixHex(color, theme.accent, 0.5), Math.min(1, 0.3 + 0.7 * glow))));
  return {
    color,
    headingColor: mixHex(color, theme.accent, g),
    strongColor: mixHex(color, theme.accent, g * 0.7),
    colorAt: (t) => mixHex(color, theme.accent, g * Math.min(1, Math.max(0, t))),
    filter,
  };
}
