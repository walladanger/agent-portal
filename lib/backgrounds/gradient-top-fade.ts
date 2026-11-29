/**
 * Strength of the near-black fade at the top of scheme (and custom) gradients.
 * 0 is the combined test #4 look (more color remains at the top).
 * 1 is the Agent Portal test #1 darkness (near-black top, faint hue).
 * Shipped steps stay close to 0 (about 0.1–0.4) so the top is only slightly
 * darker than combined test #4. The stop curve is unchanged from test #4.
 * The committed default is 0.2; Warwick will pick a step from the comparison sheet.
 */
export const DEFAULT_GRADIENT_TOP_FADE = 0.2;

export function clampGradientTopFade(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_GRADIENT_TOP_FADE;
  return Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
}

let gradientTopFade = DEFAULT_GRADIENT_TOP_FADE;

export function getGradientTopFade(): number {
  return gradientTopFade;
}

/** Test and preview helper. The shipped default is DEFAULT_GRADIENT_TOP_FADE. */
export function setGradientTopFade(value: unknown): number {
  gradientTopFade = clampGradientTopFade(value);
  return gradientTopFade;
}

/**
 * Effective fade for palette and gradient stops.
 * `globalThis.__AGENT_PORTAL_GRADIENT_TOP_FADE` can override for comparison shots.
 */
export function resolveGradientTopFade(): number {
  const extra = typeof globalThis !== 'undefined'
    ? (globalThis as { __AGENT_PORTAL_GRADIENT_TOP_FADE?: unknown }).__AGENT_PORTAL_GRADIENT_TOP_FADE
    : undefined;
  if (extra !== undefined) return clampGradientTopFade(extra);
  return gradientTopFade;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
