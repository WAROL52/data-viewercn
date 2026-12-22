import { describe, expect, it } from "vitest"
import { contrastRatio, parseColor, toHex } from "./color"

const hex = (value: string): string | undefined => {
  const color = parseColor(value)
  return color && toHex(color)
}

describe("parseColor", () => {
  it("reads hex colors of every length", () => {
    expect(hex("#fff")).toBe("#ffffff")
    expect(hex("#1F2328")).toBe("#1f2328")
    expect(parseColor("#0008")?.a).toBeCloseTo(0.533, 2)
    expect(parseColor("#00000080")?.a).toBeCloseTo(0.5, 2)
  })
  it("reads rgb() in both syntaxes, with percentages and alpha", () => {
    expect(hex("rgb(9, 105, 218)")).toBe("#0969da")
    expect(hex("rgb(100% 0% 0%)")).toBe("#ff0000")
    expect(parseColor("rgba(0, 0, 0, 0.25)")?.a).toBe(0.25)
    expect(parseColor("rgb(0 0 0 / 40%)")?.a).toBe(0.4)
  })
  it("reads hsl()", () => {
    expect(hex("hsl(0 100% 50%)")).toBe("#ff0000")
    expect(hex("hsl(120, 100%, 25%)")).toBe("#008000")
    expect(hex("hsl(240deg 100% 50%)")).toBe("#0000ff")
    expect(hex("hsl(-120 100% 50%)")).toBe("#0000ff")
  })
  it("reads oklch(), clipped to what a screen shows", () => {
    expect(hex("oklch(1 0 0)")).toBe("#ffffff")
    expect(hex("oklch(0% 0 none)")).toBe("#000000")
    expect(hex("oklch(0.628 0.2577 29.23)")).toBe("#ff0000")
    expect(hex("oklch(0.7 0.4 150)")).toBe(hex("oklch(70% 100% 150deg)"))
    expect(parseColor("oklch(1 0 0 / 10%)")?.a).toBeCloseTo(0.1)
  })
  it("reads the few names a theme uses", () => {
    expect(hex(" White ")).toBe("#ffffff")
    expect(hex("black")).toBe("#000000")
    expect(parseColor("transparent")?.a).toBe(0)
  })
  it("says nothing of what it can't read", () => {
    for (const value of [
      "var(--a)",
      "tomato",
      "#12",
      "#ggg",
      "rgb(1 2)",
      "rgb(a b c)",
      "lab(1 2 3)",
      "",
    ])
      expect(parseColor(value)).toBeUndefined()
  })
})

describe("contrastRatio", () => {
  const color = (value: string) => parseColor(value) as NonNullable<ReturnType<typeof parseColor>>
  it("is the ratio of WCAG, whichever color is the lighter", () => {
    expect(contrastRatio(color("#000"), color("#fff"))).toBeCloseTo(21)
    expect(contrastRatio(color("#fff"), color("#000"))).toBeCloseTo(21)
    expect(contrastRatio(color("#767676"), color("#fff"))).toBeCloseTo(4.54, 2)
  })
  it("lays a see-through color over its background first", () => {
    expect(contrastRatio(color("transparent"), color("#fff"))).toBeCloseTo(1)
    expect(contrastRatio(color("rgb(0 0 0 / 50%)"), color("#fff"))).toBeCloseTo(3.98, 1)
  })
})
