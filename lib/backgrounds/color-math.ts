/** Small pure color helpers used to derive our defaults from reference looks. */
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Crash hardening at the persistence boundary: a malformed persisted hex must not
 * NaN-crash native views (Skia canvas, animated layers) that receive derived colors.
 */
function safeHex(input: unknown): string {
  return typeof input === 'string' && HEX.test(input) ? input : '#000000';
}
export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(safeHex(hex).slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Rotates hue by `deg`. Near-neutral colors (white/black/grey) have no hue to rotate,
 * so they get a faint tint at the rotated hue instead (saturation `neutralTint`).
 */
export function hueShift(hex: string, deg: number, neutralTint = 0.35): string {
  const [h, s, l] = hexToHsl(hex);
  const nh = ((h + deg) % 360 + 360) % 360;
  if (s < 0.05) return hslToHex(nh, l > 0.9 || l < 0.1 ? neutralTint : s + neutralTint, l > 0.97 ? 0.92 : l < 0.03 ? 0.04 : l);
  return hslToHex(nh, s, l);
}

export function hueDistance(a: string, b: string) {
  const d = Math.abs(hexToHsl(a)[0] - hexToHsl(b)[0]) % 360;
  return Math.min(d, 360 - d);
}

/**
 * JS twin of the shaders' `finish()` invert: positive mixes toward the inverse color, negative
 * flips the color around grey (hue inverted, brightness kept). Used by the non-shader styles.
 */
export function invertHex(hex: string, amount: number): string {
  const src = safeHex(hex);
  if (!amount) return src;
  const n = parseInt(src.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const k = Math.min(1, Math.abs(amount));
  const grey2 = ((c[0] + c[1] + c[2]) / 3) * 2;
  const out = c.map((v) => {
    const target = amount > 0 ? 1 - v : Math.min(1, Math.max(0, grey2 - v));
    return v + (target - v) * k;
  });
  return `#${out.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(safeHex(a).slice(1), 16); const pb = parseInt(safeHex(b).slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

/** Hex -> [hue 0..360, saturation 0..1, value 0..1] (for the color picker). */
export function hexToHsv(hex: string): [number, number, number] {
  const n = parseInt(safeHex(hex).slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  let h = 0;
  if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h * 60) + 360) % 360, max === 0 ? 0 : d / max, max];
}

export function hsvToHex(h: number, s: number, v: number): string {
  const f = (k: number) => { const x = (k + h / 60) % 6; return v - v * s * Math.max(0, Math.min(x, 4 - x, 1)); };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Accepts "#abc", "abc", "#aabbcc" or "aabbcc"; returns a lowercase "#aabbcc" or null. */
export function parseHex(input: string): string | null {
  if (typeof input !== 'string') return null;
  const v = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(v)) return `#${v.split('').map((c) => c + c).join('')}`.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(v)) return `#${v}`.toLowerCase();
  return null;
}

export function rgbBytesToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`;
}

/** CIEDE2000 color difference of two #rrggbb colors (1 = a just-noticeable difference). */
export function deltaE00(a: string, b: string): number {
  const lab = (hex: string) => {
    const n = parseInt(safeHex(hex).slice(1), 16);
    const lin = (c: number) => {
      const x = c / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), bl = lin(n & 255);
    const x = (r * 0.4124564 + g * 0.3575761 + bl * 0.1804375) / 0.95047;
    const y = (r * 0.2126729 + g * 0.7151522 + bl * 0.0721750) / 1;
    const z = (r * 0.0193339 + g * 0.1191920 + bl * 0.9503041) / 1.08883;
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))] as [number, number, number];
  };
  const [L1, a1, b1] = lab(a);
  const [L2, a2, b2] = lab(b);
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cab = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cab ** 7 / (Cab ** 7 + 25 ** 7)));
  const ap1 = a1 * (1 + G);
  const ap2 = a2 * (1 + G);
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  const hp = (ax: number, by: number) => {
    if (ax === 0 && by === 0) return 0;
    const h = Math.atan2(by, ax) * (180 / Math.PI);
    return h < 0 ? h + 360 : h;
  };
  const h1 = hp(ap1, b1);
  const h2 = hp(ap2, b2);
  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = h2 - h1;
  if (Cp1 * Cp2 === 0) dh = 0;
  else if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * Math.PI) / 360);
  const L_ = (L1 + L2) / 2;
  const C_ = (Cp1 + Cp2) / 2;
  let h_ = h1 + h2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(h1 - h2) > 180) h_ += h1 + h2 < 360 ? 360 : -360;
    h_ /= 2;
  }
  const T = 1 - 0.17 * Math.cos((h_ - 30) * Math.PI / 180) + 0.24 * Math.cos((2 * h_) * Math.PI / 180)
    + 0.32 * Math.cos((3 * h_ + 6) * Math.PI / 180) - 0.2 * Math.cos((4 * h_ - 63) * Math.PI / 180);
  const SL = 1 + (0.015 * (L_ - 50) ** 2) / Math.sqrt(20 + (L_ - 50) ** 2);
  const SC = 1 + 0.045 * C_;
  const SH = 1 + 0.015 * C_ * T;
  const RT = -2 * Math.sqrt(C_ ** 7 / (C_ ** 7 + 25 ** 7)) * Math.sin((60 * Math.exp(-(((h_ - 275) / 25) ** 2))) * Math.PI / 180);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
