/**
 * What the sidebar's selectors hold, and the values of settings each choice stands for. A choice sits
 * between the application's theme and what is set by hand.
 */
import { FONTS, fontStack } from "./fonts"
import { BASE_COLORS, type Palette, THEME_COLORS } from "./palettes"
import type { Mode } from "./registry"
import { STYLES, style } from "./styles"

export interface Choices {
  style: string
  baseColor: string
  /** The theme color; `""` keeps the base color's. */
  accent: string
  /** `""` keeps the package's chart palette. */
  chart: string
  /** `""` keeps the style's font, else the application's. */
  font: string
  heading: string
  radius: string
}

export const DEFAULT_CHOICES: Choices = {
  style: "nova",
  baseColor: "neutral",
  accent: "",
  chart: "",
  font: "",
  heading: "",
  radius: "",
}

export const CHOICE_KEYS = Object.keys(DEFAULT_CHOICES) as (keyof Choices)[]

export const RADII: Record<string, string> = {
  none: "0rem",
  small: "0.45rem",
  medium: "0.625rem",
  large: "0.875rem",
}

export const CHART_CHOICES: readonly string[] = [
  ...Object.keys(BASE_COLORS),
  ...Object.keys(THEME_COLORS),
]

const fonts = ["", ...FONTS.map((f) => f.id)]

export const OPTIONS: Record<keyof Choices, readonly string[]> = {
  style: STYLES.map((s) => s.id),
  baseColor: Object.keys(BASE_COLORS),
  accent: ["", ...Object.keys(THEME_COLORS)],
  chart: ["", ...CHART_CHOICES],
  font: fonts,
  heading: fonts,
  radius: ["", ...Object.keys(RADII)],
}

export function readChoices(value: unknown): Choices {
  const record = (typeof value === "object" && value) || {}
  return Object.fromEntries(
    CHOICE_KEYS.map((key) => {
      const asked = (record as Partial<Record<string, unknown>>)[key]
      const known = typeof asked === "string" && OPTIONS[key].includes(asked)
      return [key, known ? asked : DEFAULT_CHOICES[key]]
    }),
  ) as unknown as Choices
}

/** shadcn's charts have five shades; the package has eight series, the last three between them. */
const BETWEEN: [n: number, a: number, b: number][] = [
  [6, 1, 2],
  [7, 3, 4],
  [8, 4, 5],
]

const series = (shades: Record<string, string>): Record<string, string> => ({
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`chart-${n}`, shades[`chart-${n}`] as string])),
  ...Object.fromEntries(
    BETWEEN.map(([n, a, b]) => [
      `chart-${n}`,
      `color-mix(in oklab, ${shades[`chart-${a}`]}, ${shades[`chart-${b}`]})`,
    ]),
  ),
})

const tokens = (palette: Record<string, string>, keep: (token: string) => boolean) =>
  Object.fromEntries(Object.entries(palette).filter(([token]) => keep(token)))

export function choiceValues(choices: Choices): Record<Mode, Record<string, string>> {
  const look = style(choices.style)
  const shape: Record<string, string> = { ...look?.values }
  if (choices.radius) shape.radius = RADII[choices.radius] as string
  const font = fontStack(choices.font || (look?.font ?? ""))
  if (font) shape.font = font
  const heading = fontStack(choices.heading || (look?.heading ?? ""))
  if (heading) shape["dv-heading-font"] = heading

  const colors = (mode: Mode): Record<string, string> => {
    const base =
      choices.baseColor === DEFAULT_CHOICES.baseColor
        ? {}
        : tokens((BASE_COLORS[choices.baseColor] as Palette)[mode], (t) => !t.startsWith("chart-"))
    const accent = THEME_COLORS[choices.accent]?.[mode] ?? {}
    const chart = (THEME_COLORS[choices.chart] ?? BASE_COLORS[choices.chart])?.[mode]
    return {
      ...base,
      ...tokens(accent, (t) => !t.startsWith("chart-")),
      ...(chart ? series(chart) : {}),
    }
  }
  // What isn't themed has its value under `light`.
  return { light: { ...shape, ...colors("light") }, dark: colors("dark") }
}
