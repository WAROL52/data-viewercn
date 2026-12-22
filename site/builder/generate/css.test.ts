import { describe, expect, it } from "vitest"
import { DEFAULTS, INITIAL, setTheme, setValue } from "../state"
import { previewCss, toCss } from "./css"

const set = (state = INITIAL, id: string, value: string, mode: "light" | "dark" = "light") =>
  setValue(state, id, mode, value)

describe("toCss", () => {
  it("is empty when nothing changed", () => {
    expect(toCss(INITIAL)).toBe("")
  })

  // `:root` written after the theme would win over its `.dark` too: both modes are said.
  it("says both modes of a themed setting changed in one", () => {
    expect(toCss(set(INITIAL, "primary", "#0969da"))).toBe(
      `:root {\n  --primary: #0969da;\n}\n\n.dark {\n  --primary: ${DEFAULTS.dark.primary};\n}\n`,
    )
    expect(toCss(set(INITIAL, "primary", "#4493f8", "dark"))).toContain(
      `:root {\n  --primary: ${DEFAULTS.light.primary};`,
    )
  })

  it("can follow the system for the dark mode", () => {
    expect(toCss(set(INITIAL, "primary", "red"), { dark: "media" })).toContain(
      `@media (prefers-color-scheme: dark) {\n  :root {\n    --primary: ${DEFAULTS.dark.primary};\n  }\n}\n`,
    )
  })

  it("writes each setting where it applies, in the registry's order", () => {
    let state = set(INITIAL, "roadmap-row-height", "3rem")
    state = set(state, "font", "Georgia, serif")
    state = set(state, "radius", "0px")
    state = set(state, "roadmap-head-height", "4rem")
    expect(toCss(state)).toBe(
      ':root {\n  --radius: 0px;\n}\n\nbody {\n  font-family: Georgia, serif;\n}\n\n[data-slot="roadmap"] {\n  --dv-row-height: 3rem;\n  --dv-head-height: 4rem;\n}\n',
    )
  })

  it("leaves out what the application already has", () => {
    expect(toCss(set(setTheme(INITIAL, ":root { --radius: 0px }"), "radius", "0px"))).toBe("")
  })
})

describe("previewCss", () => {
  it("says the whole theme of one mode, stronger than the page's own", () => {
    const css = previewCss(set(INITIAL, "primary", "#4493f8", "dark"), "dark")
    expect(css).toContain(":root:root {\n  color-scheme: dark;")
    expect(css).toContain("--primary: #4493f8;")
    expect(css).toContain(`--background: ${DEFAULTS.dark.background};`)
    expect(css).not.toContain("data-slot")
    expect(css).not.toContain("font-family")
  })

  it("carries the application's theme, its own variables included", () => {
    const state = setTheme(
      INITIAL,
      ':root { --brand: red; --primary: var(--brand) } .dark { --brand: blue } [data-slot="board"] { --dv-head-height: 5rem }',
    )
    const dark = previewCss(state, "dark")
    expect(dark).toContain("--brand: blue;")
    expect(dark).toContain("--primary: var(--brand);")
    expect(dark).toContain("--dv-head-height: 5rem;")
    expect(previewCss(state, "light")).toContain("--brand: red;")
  })

  it("adds the other rules only once changed", () => {
    const css = previewCss(set(set(INITIAL, "font", "serif"), "board-head-height", "3rem"), "light")
    expect(css).toContain("body {\n  font-family: serif;\n}")
    expect(css).toContain('[data-slot="board"] {\n  --dv-head-height: 3rem;\n}')
  })
})

describe("the details of a style", () => {
  it("leaves the stylesheet's fallbacks alone until one is set", () => {
    expect(previewCss(INITIAL, "light")).not.toContain("--dv-card-shadow")
    const state = setValue(INITIAL, "dv-card-shadow", "light", "0 1px 2px #0002")
    expect(previewCss(state, "dark")).toContain("--dv-card-shadow: 0 1px 2px #0002;")
    expect(toCss(state)).toContain("--dv-card-shadow: 0 1px 2px #0002;")
  })
})
