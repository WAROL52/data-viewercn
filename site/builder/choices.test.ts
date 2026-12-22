import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  CHART_CHOICES,
  CHOICE_KEYS,
  choiceValues,
  DEFAULT_CHOICES,
  OPTIONS,
  readChoices,
} from "./choices"
import { FONTS, fontPackage, fontStack } from "./fonts"
import { setting } from "./registry"
import { STYLES, style } from "./styles"
import { isSafeValue } from "./values"

const one = (patch: object) => choiceValues({ ...DEFAULT_CHOICES, ...patch })

describe("the styles", () => {
  it("are shadcn's eight, in the order its menu shows them", () => {
    expect(STYLES.map((s) => s.label)).toEqual([
      "Vega",
      "Nova",
      "Maia",
      "Lyra",
      "Mira",
      "Luma",
      "Sera",
      "Rhea",
    ])
  })

  it("only set settings that exist, one value for both modes, with safe values", () => {
    for (const s of STYLES)
      for (const [id, value] of Object.entries(s.values)) {
        expect(setting(id)?.themed, `${s.id} ${id}`).toBe(false)
        expect(isSafeValue(value), value).toBe(true)
      }
  })

  it("look different from each other", () => {
    const looks = STYLES.map((s) => JSON.stringify([s.values, s.controls, s.font, s.heading]))
    expect(new Set(looks).size).toBe(8)
  })

  it("leaves the package as it is under Nova", () => {
    expect(style("nova")?.values).toEqual({})
    expect(one({})).toEqual({ light: {}, dark: {} })
  })

  it("is angular under Lyra and Sera, with their fonts", () => {
    expect(one({ style: "lyra" }).light).toMatchObject({
      radius: "0rem",
      font: fontStack("jetbrains-mono"),
    })
    expect(one({ style: "sera" }).light).toMatchObject({
      "dv-label-transform": "uppercase",
      "dv-heading-font": fontStack("playfair-display"),
    })
  })
})

describe("the choices", () => {
  it("paints a base color in both modes, over every token", () => {
    const values = one({ baseColor: "stone" })
    expect(Object.keys(values.light)).toContain("background")
    expect(values.dark.background).not.toBe(values.light.background)
  })

  it("lets a theme color repaint the accents only", () => {
    expect(Object.keys(one({ accent: "red" }).light).sort()).toEqual([
      "primary",
      "primary-foreground",
      "secondary",
      "secondary-foreground",
    ])
  })

  it("fills the eight series from the five shades of a chart color", () => {
    const { light } = one({ chart: "blue" })
    expect(Object.keys(light).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chart-${n}`))
    expect(light["chart-6"]).toMatch(/^color-mix/)
    expect(one({ chart: "slate" }).light["chart-1"]).toBeDefined()
    expect(CHART_CHOICES).toContain("slate")
  })

  it("lets a radius or a font chosen beat the style's", () => {
    const values = one({ style: "lyra", radius: "large", font: "lora", heading: "inter" }).light
    expect(values).toMatchObject({
      radius: "0.875rem",
      font: fontStack("lora"),
      "dv-heading-font": fontStack("inter"),
    })
  })

  it("has a stack for every font, falling back to its kind", () => {
    expect(FONTS).toHaveLength(26)
    expect(fontStack("geist-mono")).toBe('"Geist Mono Variable", monospace')
    expect(fontStack("instrument-serif")).toBe('"Instrument Serif", serif')
    expect(fontStack("inter")).toBe('"Inter Variable", sans-serif')
    expect(fontStack("comic")).toBeUndefined()
  })

  it("keeps the default of what it can't read", () => {
    expect(readChoices(null)).toEqual(DEFAULT_CHOICES)
    expect(readChoices({ style: "lyra", baseColor: "pink", accent: 3, other: "x" })).toEqual({
      ...DEFAULT_CHOICES,
      style: "lyra",
    })
  })

  it("offers the default of each first", () => {
    for (const key of CHOICE_KEYS) expect(OPTIONS[key]).toContain(DEFAULT_CHOICES[key])
  })
})

describe("the fonts of the preview", () => {
  it("are all self-hosted", () => {
    const css = readFileSync("site/app/builder/preview/fonts.css", "utf8")
    for (const font of FONTS) expect(css).toContain(`@import "${fontPackage(font)}";`)
  })
})
