/** CSS colors, as far as a theme writes them, and the contrast of WCAG 2. No DOM. */

/** sRGB channels from 0 to 1. */
export interface Color {
  r: number
  g: number
  b: number
  a: number
}

const NAMES: Record<string, Color> = {
  white: { r: 1, g: 1, b: 1, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
}

const clip = (n: number): number => Math.min(1, Math.max(0, n))

/** A number, or a percentage of `whole`. "none" is zero. */
const amount = (text: string, whole: number): number =>
  text === "none"
    ? 0
    : text.endsWith("%")
      ? (Number(text.slice(0, -1)) / 100) * whole
      : Number(text)

const hexColor = (digits: string): Color | undefined => {
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(digits)) return undefined
  const full = digits.length <= 4 ? digits.replace(/./g, "$&$&") : digits
  const at = (i: number): number => Number.parseInt(full.slice(i, i + 2), 16) / 255
  return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) : 1 }
}

const fromHsl = (h: number, s: number, l: number, a: number): Color => {
  const hue = ((h % 360) + 360) % 360
  const channel = (n: number): number => {
    const k = (n + hue / 30) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return { r: channel(0), g: channel(8), b: channel(4), a }
}

const gamma = (n: number): number =>
  clip(n <= 0.0031308 ? 12.92 * n : 1.055 * n ** (1 / 2.4) - 0.055)

const fromOklch = (L: number, C: number, h: number, alpha: number): Color => {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return {
    r: gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha,
  }
}

/** The color a value names, or undefined: a `var()` is for the caller to resolve. */
export function parseColor(value: string): Color | undefined {
  const text = value.trim().toLowerCase()
  if (text.startsWith("#")) return hexColor(text.slice(1))
  const call = /^(rgba?|hsla?|oklch)\((.*)\)$/.exec(text)
  if (!call) return NAMES[text]
  const [, name, inside] = call as unknown as [string, string, string]
  const parts = inside.split(/[\s,/]+/).filter(Boolean)
  if (parts.length !== 3 && parts.length !== 4) return undefined
  const [x, y, z, alpha = "1"] = parts as [string, string, string, string?]
  const a = clip(amount(alpha, 1))
  const angle = (hue: string): number => amount(hue.replace(/deg$/, ""), 360)
  const color = name.startsWith("rgb")
    ? {
        r: clip(amount(x, 255) / 255),
        g: clip(amount(y, 255) / 255),
        b: clip(amount(z, 255) / 255),
        a,
      }
    : name.startsWith("hsl")
      ? fromHsl(angle(x), clip(amount(y, 100) / 100), clip(amount(z, 100) / 100), a)
      : // 100% of the chroma of oklch() is 0.4.
        fromOklch(amount(x, 1), amount(y, 0.4), angle(z), a)
  return Object.values(color).some(Number.isNaN) ? undefined : color
}

export const toHex = ({ r, g, b }: Color): string =>
  `#${[r, g, b]
    .map((n) =>
      Math.round(clip(n) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`

/** A color laid over an opaque one. */
export const over = (top: Color, under: Color): Color => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
})

const luminance = ({ r, g, b }: Color): number => {
  const linear = (n: number): number => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** The contrast of a color on an opaque background: 1 to 21. */
export function contrastRatio(color: Color, background: Color): number {
  const [light, dark] = [luminance(over(color, background)), luminance(background)].sort(
    (a, b) => b - a,
  ) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}
