import { describe, expect, it } from 'vitest';

import { normalizeAppearance, resolveThemeTokens } from '../../lib/backgrounds/appearance';
import { BUBBLE_STYLES, bubbleSurfaces, resolveBubbles } from '../../lib/backgrounds/bubble-styles';
import { COLOR_THEME_IDS, COLOR_THEMES, contrastRatio, hexToRgb } from '../../lib/backgrounds/color-themes';

describe('chat bubble styles', () => {
  it('defaults to the original theme look and normalizes stored values', () => {
    expect(normalizeAppearance({}).bubbleStyle).toBe('theme');
    expect(normalizeAppearance({ bubbleStyle: 'outline' }).bubbleStyle).toBe('outline');
    expect(normalizeAppearance({ bubbleStyle: 'neon' }).bubbleStyle).toBe('theme');
    const th = COLOR_THEMES.deepIndigo;
    expect(resolveBubbles('theme', th, 'p')).toMatchObject({ userBg: th.primary, userText: '#ffffff', assistantBg: 'p' });
  });

  it('uses the Portal brand orange on the Portal theme', () => {
    const b = resolveBubbles('solid', COLOR_THEMES.portal, 'p');
    expect(b.userBg).toBe('#ff5a1f');
    expect(resolveBubbles('outline', COLOR_THEMES.portal, 'p').userBorder).toBe('#ff5a1f');
    expect(resolveBubbles('gradient', COLOR_THEMES.portal, 'p').userGradient).toHaveLength(2);
    expect(resolveThemeTokens(normalizeAppearance({ themeId: 'portal', bubbleStyle: 'charcoal', surface: 'tinted' })).bubble.assistantBorder).toMatch(/^rgba\(255, 90, 31/);
  });

  it.each(COLOR_THEME_IDS.flatMap((id) => BUBBLE_STYLES.map((s) => [id, s] as const)))('%s / %s keeps message text at WCAG AA', (id, style) => {
    const s = bubbleSurfaces(style, COLOR_THEMES[id]);
    for (const surface of s.user) {
      expect(contrastRatio(hexToRgb(s.userText), hexToRgb(surface)), `user on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(hexToRgb(s.assistantText), hexToRgb(s.assistant))).toBeGreaterThanOrEqual(4.5);
  });
});
