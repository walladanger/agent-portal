/**
 * Very slight scheme-color tint for chat chrome (assistant/user bubbles and the
 * composer). 0 is the current neutral grey (#1f1f1f / #454545, user #262626 /
 * #4a4a4a). Positive amounts mix that much of the scheme accent into the fill
 * and outline. Text, muted, icon and ink stay neutral so contrast is unchanged
 * in hue. Prototype hook for comparison shots; the shipped default is 0.
 */
import { mixHex, parseHex } from './color-math';
import { CHROME } from './schemes';

/** Comparison-sheet steps: current, then about 4%, 8% and 12%. */
export const BUBBLE_TINT_OPTIONS = [0, 0.04, 0.08, 0.12] as const;
export const DEFAULT_BUBBLE_TINT = 0;

export function clampBubbleTint(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_BUBBLE_TINT;
  return Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
}

let bubbleTint = DEFAULT_BUBBLE_TINT;

export function getBubbleTint(): number {
  return bubbleTint;
}

/** Test and preview helper. The shipped default is DEFAULT_BUBBLE_TINT (neutral). */
export function setBubbleTint(value: unknown): number {
  bubbleTint = clampBubbleTint(value);
  return bubbleTint;
}

/**
 * Effective tint for bubbles and composer chrome.
 * `globalThis.__AGENT_PORTAL_BUBBLE_TINT` can override for comparison shots.
 */
export function resolveBubbleTint(): number {
  const extra = typeof globalThis !== 'undefined'
    ? (globalThis as { __AGENT_PORTAL_BUBBLE_TINT?: unknown }).__AGENT_PORTAL_BUBBLE_TINT
    : undefined;
  if (extra !== undefined) return clampBubbleTint(extra);
  return bubbleTint;
}

/** Mix `tint` of `accent` into a neutral chrome hex. 0 returns the input unchanged. */
export function tintNeutral(hex: string, accent: string, tint: number): string {
  const t = clampBubbleTint(tint);
  if (t === 0) return hex;
  const color = parseHex(accent) ?? accent;
  return mixHex(hex, color, t);
}

export type ChromeTokens = { [K in keyof typeof CHROME]: (typeof CHROME)[K] extends number ? (typeof CHROME)[K] : string };

/** Tint fills and outlines only; text / muted / icon / ink stay neutral. */
export function tintChrome(chrome: typeof CHROME | ChromeTokens, accent: string, tint: number): ChromeTokens {
  const t = clampBubbleTint(tint);
  if (t === 0) return { ...chrome };
  return {
    ...chrome,
    fill: tintNeutral(chrome.fill, accent, t),
    fillAlt: tintNeutral(chrome.fillAlt, accent, t),
    border: tintNeutral(chrome.border, accent, t),
    altBorder: tintNeutral(chrome.altBorder, accent, t),
    userFill: tintNeutral(chrome.userFill, accent, t),
    userBorder: tintNeutral(chrome.userBorder, accent, t),
  };
}
