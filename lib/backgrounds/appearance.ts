/**
 * Appearance = color scheme + brightness + motion + fonts + text scale + icon pack + text effects.
 * Pure model; `resolveThemeTokens` produces the patch applied to theme/tokens.ts.
 * Legacy theme / gradient / bubble / surface fields are migrated in `normalizeAppearance`.
 */
import { DEFAULT_BUBBLE_STYLE, resolveBubbles, type BubbleStyle, isBubbleStyle } from './bubble-styles';
import { ICON_PACKS, type IconPack } from './icon-packs';
import { isCodeFontId, isUiFontId, TEXT_SCALE_MAX, TEXT_SCALE_MIN, type CodeFontId, type UiFontId } from './fonts';
import { DEFAULT_SKIN, isSkinId, SKINS, type SkinId } from './skins';
import { parseHex } from './color-math';
import { resolveBubbleTint, tintChrome } from './bubble-tint';
import { CHROME, clampBrightness, DEFAULT_BRIGHTNESS, DEFAULT_CUSTOM_COLOR, DEFAULT_SCHEME, isSchemeId, schemeColors, schemeFromLegacy, type SchemeId } from './schemes';
import { DEFAULT_TEXT_EFFECTS, normalizeTextEffects, type TextEffects } from './text-effects';

export { ICON_PACKS, type IconPack };

const isIconPack = (v: unknown): v is IconPack => typeof v === 'string' && (ICON_PACKS as readonly string[]).includes(v);
const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export type AppearanceSettings = {
  schemeId: SchemeId;
  /** User-picked highlight when schemeId is `custom`. */
  customColor: string;
  /** 0 = darker, 0.5 = the designed look, 1 = brighter. */
  brightness: number;
  /** Subtle bottom-glow drift; always respects OS reduce-motion. */
  motion: boolean;
  /**
   * When on, the home-screen icon follows the active scheme (or the nearest
   * preset, for a custom color). Off (the default) keeps the grey BG4 launcher icon.
   */
  matchIcon: boolean;
  skinId: SkinId;
  uiFont: UiFontId;
  codeFont: CodeFontId;
  textScale: number;
  iconPack: IconPack;
  text: TextEffects;
  /** Up to three user colors rendered as morphing glow orbs behind the app; empty = scheme gradient only. */
  orbColors: string[];
  /** Edge blur ramp strength (0-100) at the transcript top/bottom; 0 = off. */
  edgeBlur: number;
  /** When true the edge blur ramp contributes nothing while the amount survives. */
  edgeBlurMuted: boolean;
  /** Bubble fill transparency (0-20 percent); 0 = opaque. */
  bubbleTransparency: number;
  /** When true the bubble transparency contributes nothing while the amount survives. */
  bubbleTransparencyMuted: boolean;
};

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  schemeId: DEFAULT_SCHEME,
  customColor: DEFAULT_CUSTOM_COLOR,
  brightness: DEFAULT_BRIGHTNESS,
  motion: true,
  matchIcon: false,
  skinId: DEFAULT_SKIN,
  uiFont: 'system',
  codeFont: 'system',
  textScale: 1,
  iconPack: 'material',
  text: DEFAULT_TEXT_EFFECTS,
  orbColors: [],
  edgeBlur: 60,
  edgeBlurMuted: false,
  bubbleTransparency: 10,
  bubbleTransparencyMuted: false,
};

export type AppearanceSource = Partial<AppearanceSettings> & {
  /** Legacy fields from ui.appearance.v1 / saved presets. */
  themeId?: unknown;
  bubbleStyle?: unknown;
  surface?: unknown;
};

export function normalizeAppearance(input: unknown, background?: { colorA?: unknown; colorB?: unknown; colorBack?: unknown; kind?: unknown; motion?: unknown; intensity?: unknown }): AppearanceSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as AppearanceSource;
  const scale = typeof raw.textScale === 'number' && Number.isFinite(raw.textScale) ? Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, raw.textScale)) : 1;
  const schemeId = isSchemeId(raw.schemeId) || raw.schemeId === 'ember'
    ? schemeFromLegacy({ schemeId: raw.schemeId, themeId: raw.themeId, ...background })
    : schemeFromLegacy({ themeId: raw.themeId, ...background });
  const customColor = parseHex(typeof raw.customColor === 'string' ? raw.customColor : '') ?? DEFAULT_CUSTOM_COLOR;
  const brightness = raw.brightness != null ? clampBrightness(raw.brightness) : DEFAULT_BRIGHTNESS;
  const motion = raw.motion === false || background?.motion === false ? false : true;
  // Fresh installs and missing values stay off so the grey default launcher is kept.
  // An explicitly saved true (combined test #3 defaulted it on) is preserved.
  const matchIcon = raw.matchIcon == null ? DEFAULT_APPEARANCE.matchIcon : raw.matchIcon !== false;
  return {
    schemeId: schemeId === 'custom' ? 'custom' : schemeId,
    customColor,
    brightness,
    motion,
    matchIcon,
    skinId: isSkinId(raw.skinId) ? raw.skinId : DEFAULT_APPEARANCE.skinId,
    uiFont: isUiFontId(raw.uiFont) ? raw.uiFont : 'system',
    codeFont: isCodeFontId(raw.codeFont) ? raw.codeFont : 'system',
    textScale: Math.round(scale * 100) / 100,
    iconPack: isIconPack(raw.iconPack) ? raw.iconPack : 'material',
    text: normalizeTextEffects(raw.text),
    orbColors: Array.isArray(raw.orbColors) ? raw.orbColors.filter((c): c is string => isHexColor(c)).slice(0, 3) : [],
    edgeBlur: typeof raw.edgeBlur === 'number' && Number.isFinite(raw.edgeBlur) ? Math.min(100, Math.max(0, Math.round(raw.edgeBlur))) : 60,
    edgeBlurMuted: raw.edgeBlurMuted === true,
    bubbleTransparency: typeof raw.bubbleTransparency === 'number' && Number.isFinite(raw.bubbleTransparency) ? Math.min(20, Math.max(0, Math.round(raw.bubbleTransparency))) : 10,
    bubbleTransparencyMuted: raw.bubbleTransparencyMuted === true,
  };
}

const rgba = ([r, g, b]: [number, number, number], a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;
const hexRgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export const BASE_RADIUS = { sm: 8, md: 12, lg: 18, xl: 24 } as const;
export const BASE_SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export function resolveThemeTokens(appearance: AppearanceSettings) {
  const colors = schemeColors(appearance.schemeId, appearance.brightness, appearance.customColor);
  const skin = SKINS[appearance.skinId] ?? SKINS[DEFAULT_SKIN];
  const chrome = tintChrome(CHROME, colors.accent, resolveBubbleTint());
  const transparency = appearance.bubbleTransparencyMuted ? 0 : (appearance.bubbleTransparency ?? 0) / 100;
  const alpha = Math.max(0, Math.min(1, 1 - transparency));
  const toBubbleFill = (hex: string) => transparency > 0 ? `rgba(${hexRgb(hex).join(", ")}, ${alpha})` : hex;
  const scale = (o: Record<string, number>, k: number) => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, Math.round(v * k)]));
  return {
    palette: {
      brand: colors.accent,
      bgDeep: colors.base,
      bg: colors.base,
      bgRaised: CHROME.fill,
      primary: colors.accent,
      primarySoft: colors.accent,
      accent: colors.accent,
      text: CHROME.text,
      textMuted: CHROME.muted,
      icon: CHROME.muted,
    },
    glass: {
      panel: 'rgba(31, 31, 31, 0.92)',
      panelStrong: 'rgba(31, 31, 31, 0.96)',
      panelAlt: 'rgba(69, 69, 69, 0.35)',
      border: 'rgba(69, 69, 69, 1)',
      borderStrong: 'rgba(90, 90, 90, 1)',
      blurIntensity: skin.blur ? 40 : 0,
    },
    bubble: {
      userBg: toBubbleFill(chrome.userFill),
      userBorder: chrome.userBorder,
      userBorderWidth: 1,
      userText: CHROME.text,
      userGradient: null,
      assistantBg: toBubbleFill(chrome.fill),
      assistantBorder: chrome.border,
      assistantBorderWidth: 1,
      assistantText: CHROME.text,
      assistantMuted: CHROME.muted,
    },
    chrome: { ...chrome },
    overlay: { tint: rgba(hexRgb(colors.base), 0.35), gradient: [colors.base, colors.mid, colors.accent] as [string, string, string] },
    radius: scale(BASE_RADIUS, skin.radiusScale) as Record<keyof typeof BASE_RADIUS, number>,
    spacing: scale(BASE_SPACING, skin.spacingScale) as Record<keyof typeof BASE_SPACING, number>,
  };
}

/** @deprecated Kept so older tests / imports compile; unused by the new appearance UI. */
export type { BubbleStyle };
export { DEFAULT_BUBBLE_STYLE, isBubbleStyle, resolveBubbles };
