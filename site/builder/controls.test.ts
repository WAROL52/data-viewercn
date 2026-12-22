import { describe, expect, it } from "vitest"
import { controlsCss } from "./controls"
import { previewCss, toCss } from "./generate/css"
import { choose, INITIAL } from "./state"
import { STYLES, style } from "./styles"

describe("the components of the preview", () => {
  it("are left as they are under Nova", () => {
    expect(controlsCss(style("nova")?.controls)).toBe("")
  })

  it("take the look of each other style, in the preview only", () => {
    for (const s of STYLES.filter((other) => other.controls)) {
      const state = choose(INITIAL, "style", s.id)
      expect(previewCss(state, "light"), s.id).toContain(controlsCss(s.controls))
      expect(toCss(state), s.id).not.toContain("group/button")
    }
  })

  it("leaves the cells of the table alone", () => {
    expect(controlsCss(style("sera")?.controls)).toContain(':not([data-slot="table-cell"] > *)')
  })

  it("draws the field of the style", () => {
    expect(controlsCss(style("sera")?.controls)).toContain("border-bottom-color: var(--input)")
    expect(controlsCss(style("sera")?.controls)).toContain("text-transform: uppercase")
    expect(controlsCss(style("maia")?.controls)).toContain("var(--input) 30%")
    expect(controlsCss(style("luma")?.controls)).toContain("var(--input) 50%")
    expect(controlsCss(style("lyra")?.controls)).not.toContain("uppercase")
  })
})
