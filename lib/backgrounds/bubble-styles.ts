/**
 * Chat bubble styles. Each style derives user / assistant bubble colors from the active color theme
 * (its `brand` color when it has one, e.g. Portal #ff5a1f; otherwise primarySoft). Pure module.
 */
import { blend, type ColorTheme, hexToRgb } from './color-themes';

export const BUBBLE_STYLES = ['theme', 'solid', 'outline', 'gradient', 'soft', 'charcoal'] as const;
export type BubbleStyle = (typeof BUBBLE_STYLES)[number];
export const DEFAULT_BUBBLE_STYLE: BubbleStyle = 'theme';
export const isBubbleStyle = (v: unknown): v is BubbleStyle => typeof v === 'string' && (BUBBLE_STYLES as readonly string[]).includes(v);

export type BubbleTokens = {
  userBg: string; userBorder: string; userBorderWidth: number; userText: string;
  /** Top-left to bottom-right fill; drawn under the content when set. */
  userGradient: [string, string] | null;
  assistantBg: string; assistantBorder: string; assistantBorderWidth: number;
  assistantText: string; assistantMuted: string;
};

const hex = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const rgba = ([r, g, b]: [number, number, number], a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;
export const brandOf = (th: ColorTheme) => th.brand ?? th.primarySoft;

/** Solid color behind each bubble for contrast checks (translucent fills blended over the theme base). */
export function bubbleSurfaces(style: BubbleStyle, th: ColorTheme): { user: string[]; userText: string; assistant: string; assistantText: string } {
  const b = resolveBubbles(style, th, rgba(th.panelRgb, 0.55));
  const base = hexToRgb(th.bg);
  const solidOf = (c: string) => {
    const m = c.match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/);
    return m ? hex(blend([+m[1], +m[2], +m[3]], +m[4], base)) : c;
  };
  return {
    user: b.userGradient ? [...b.userGradient] : [solidOf(b.userBg)],
    userText: b.userText,
    assistant: solidOf(b.assistantBg),
    assistantText: b.assistantText,
  };
}

export function resolveBubbles(style: BubbleStyle, th: ColorTheme, panel: string): BubbleTokens {
  const brand = hexToRgb(brandOf(th));
  const dark = th.bgDeep;
  const assistant = { assistantBg: panel, assistantBorder: 'rgba(255, 255, 255, 0.10)', assistantBorderWidth: 1, assistantText: th.text, assistantMuted: th.textMuted };
  const warmEdge = { ...assistant, assistantBorder: rgba(brand, 0.3) };
  switch (style) {
    case 'solid':
      return { userBg: hex(brand), userBorder: hex(brand), userBorderWidth: 1, userText: dark, userGradient: null, ...warmEdge };
    case 'outline':
      return { userBg: rgba(brand, 0.16), userBorder: hex(brand), userBorderWidth: 1.5, userText: th.text, userGradient: null, ...warmEdge };
    case 'gradient': {
      const light = hex(blend([255, 255, 255], 0.18, brand));
      const deep = hex(blend([0, 0, 0], 0.1, brand));
      return { userBg: deep, userBorder: 'rgba(255, 255, 255, 0.18)', userBorderWidth: 1, userText: dark, userGradient: [light, deep], ...warmEdge };
    }
    case 'soft': {
      const terracotta = hex(blend(brand, 0.4, hexToRgb(th.bgRaised)));
      return { userBg: terracotta, userBorder: rgba(brand, 0.45), userBorderWidth: 1, userText: th.text, userGradient: null, ...assistant };
    }
    case 'charcoal': {
      const warm = blend(hexToRgb(th.bgRaised), 0.55, [16, 14, 13]);
      return {
        userBg: rgba(blend(brand, 0.14, warm), 0.92), userBorder: rgba(brand, 0.75), userBorderWidth: 1, userText: th.text, userGradient: null,
        assistantBg: rgba(warm, 0.86), assistantBorder: rgba(brand, 0.28), assistantBorderWidth: 1,
        assistantText: th.text, assistantMuted: th.textMuted,
      };
    }
    default:
      return { userBg: th.primary, userBorder: th.primary, userBorderWidth: 1, userText: '#ffffff', userGradient: null, ...assistant };
  }
}
