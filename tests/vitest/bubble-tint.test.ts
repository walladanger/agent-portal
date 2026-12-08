import { afterEach, describe, expect, it } from 'vitest';

import { DEFAULT_APPEARANCE, resolveThemeTokens } from '../../lib/backgrounds/appearance';
import {
  BUBBLE_TINT_OPTIONS,
  DEFAULT_BUBBLE_TINT,
  setBubbleTint,
  tintChrome,
  tintNeutral,
} from '../../lib/backgrounds/bubble-tint';
import { deltaE00 } from '../../lib/backgrounds/color-math';
import { contrastRatio, hexToRgb } from '../../lib/backgrounds/color-themes';
import { CHROME, SCHEMES } from '../../lib/backgrounds/schemes';

const SCHEME_ROWS = ['portal', 'blue', 'green', 'purple'] as const;

describe('bubble tint', () => {
  afterEach(() => { setBubbleTint(DEFAULT_BUBBLE_TINT); });

  it('defaults to the current neutral chrome and keeps text contrast', () => {
    expect(DEFAULT_BUBBLE_TINT).toBe(0);
    expect(BUBBLE_TINT_OPTIONS).toEqual([0, 0.04, 0.08, 0.12]);
    expect(tintChrome(CHROME, SCHEMES.portal.accent, 0)).toMatchObject({
      fill: '#1f1f1f',
      border: '#454545',
      userFill: '#262626',
      userBorder: '#4a4a4a',
      text: '#ececec',
      muted: '#a3a3a3',
      ink: '#1f1f1f',
    });
    const tokens = resolveThemeTokens(DEFAULT_APPEARANCE);
    expect(tokens.bubble.assistantBg).toBe('rgba(31, 31, 31, 0.9)');
    expect(tokens.bubble.userBg).toBe('rgba(38, 38, 38, 0.9)');
    expect(tokens.chrome.fill).toBe('#1f1f1f');
    expect(tokens.chrome.text).toBe('#ececec');
  });

  it('mixes the scheme accent into fill and outline, leaving text neutral', () => {
    expect(tintNeutral('#1f1f1f', '#ff7a45', 0.04)).toBe('#282321');
    expect(tintNeutral('#454545', '#ff7a45', 0.04)).toBe('#4c4745');
    setBubbleTint(0.08);
    const tokens = resolveThemeTokens({ ...DEFAULT_APPEARANCE, schemeId: 'portal', bubbleTransparency: 0, bubbleTransparencyMuted: true });
    expect(tokens.bubble.assistantBg).toBe('#312622');
    expect(tokens.bubble.assistantBorder).toBe('#544945');
    expect(tokens.bubble.userBg).toBe('#372d28');
    expect(tokens.bubble.userBorder).toBe('#584e4a');
    expect(tokens.bubble.userText).toBe('#ececec');
    expect(tokens.bubble.assistantText).toBe('#ececec');
    expect(tokens.chrome.ink).toBe('#1f1f1f');
    // The constant itself stays the un-tinted greys.
    expect(CHROME.fill).toBe('#1f1f1f');
  });

  it('keeps adjacent tint steps distinct and text at WCAG AA on every sheet scheme', () => {
    for (const id of SCHEME_ROWS) {
      const accent = SCHEMES[id].accent;
      const fills = BUBBLE_TINT_OPTIONS.map((t) => tintNeutral(CHROME.fill, accent, t));
      const users = BUBBLE_TINT_OPTIONS.map((t) => tintNeutral(CHROME.userFill, accent, t));
      for (let i = 1; i < fills.length; i += 1) {
        expect(fills[i], `${id} fill ${BUBBLE_TINT_OPTIONS[i]}`).not.toBe(fills[i - 1]);
        expect(deltaE00(fills[i - 1], fills[i]), `${id} fill ΔE at ${BUBBLE_TINT_OPTIONS[i]}`).toBeGreaterThan(2);
        expect(deltaE00(users[i - 1], users[i]), `${id} user ΔE at ${BUBBLE_TINT_OPTIONS[i]}`).toBeGreaterThan(2);
      }
      for (const t of BUBBLE_TINT_OPTIONS) {
        setBubbleTint(t);
        const tokens = resolveThemeTokens({ ...DEFAULT_APPEARANCE, schemeId: id, bubbleTransparency: 0, bubbleTransparencyMuted: true });
        const fill = hexToRgb(tokens.bubble.assistantBg);
        const user = hexToRgb(tokens.bubble.userBg);
        expect(contrastRatio(hexToRgb(CHROME.text), fill), `${id}@${t} text/fill`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(hexToRgb(CHROME.muted), fill), `${id}@${t} muted/fill`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(hexToRgb(CHROME.text), user), `${id}@${t} text/user`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(hexToRgb(CHROME.muted), user), `${id}@${t} muted/user`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
