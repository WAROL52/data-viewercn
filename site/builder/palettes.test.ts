import { describe, expect, it } from "vitest"
import { BASE_COLORS, label, THEME_COLORS } from "./palettes"
import { SETTINGS } from "./registry"
import { isSafeValue } from "./values"

const tokens = SETTINGS.filter((s) => s.group === "theme").map((s) => s.id)
const accents = ["primary", "primary-foreground", "secondary", "secondary-foreground"]
const shades = [1, 2, 3, 4, 5].map((n) => `chart-${n}`)

describe("the palettes", () => {
  it("offers shadcn's base colors, Slate included", () => {
    expect(Object.keys(BASE_COLORS)).toEqual(
      expect.arrayContaining(["neutral", "stone", "zinc", "gray", "slate"]),
    )
    expect(Object.keys(THEME_COLORS)).toEqual(
      expect.arrayContaining(["red", "orange", "blue", "green", "violet"]),
    )
  })

  it("gives a base color every token of a theme, in both modes", () => {
    for (const [id, base] of Object.entries(BASE_COLORS))
      for (const mode of ["light", "dark"] as const)
        expect(Object.keys(base[mode]), `${id} ${mode}`).toEqual(
          expect.arrayContaining([...tokens, ...shades]),
        )
  })

  it("gives a theme color the accents and five shades", () => {
    for (const [id, theme] of Object.entries(THEME_COLORS))
      for (const mode of ["light", "dark"] as const)
        expect(Object.keys(theme[mode]).sort(), `${id} ${mode}`).toEqual(
          [...accents, ...shades].sort(),
        )
  })

  it("holds nothing that could break out of a declaration", () => {
    for (const palette of [...Object.values(BASE_COLORS), ...Object.values(THEME_COLORS)])
      for (const value of [...Object.values(palette.light), ...Object.values(palette.dark)])
        expect(isSafeValue(value), value).toBe(true)
  })

  it("names a palette as its menu shows it", () => {
    expect(label("neutral")).toBe("Neutral")
  })
})
