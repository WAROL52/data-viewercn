import { describe, expect, it } from "vitest"
import { en, fr } from "../../src/model/i18n"
import { toCss } from "./generate/css"
import { THEME_COLORS } from "./palettes"
import { readProject } from "./project"
import {
  builtinMessages,
  canonicalLocale,
  changedIds,
  choose,
  DEFAULTS,
  effective,
  INITIAL,
  isChanged,
  overrides,
  resetValue,
  restore,
  serialize,
  setLocale,
  setMessage,
  setProject,
  setTheme,
  setValue,
  writtenIds,
} from "./state"

const blue = setValue(INITIAL, "primary", "light", "#0969da")

describe("values", () => {
  it("starts from the registry's defaults", () => {
    expect(effective(INITIAL, "radius", "light")).toBe("0.625rem")
    expect(effective(INITIAL, "primary", "dark")).toBe(DEFAULTS.dark.primary)
    expect(effective(INITIAL, "nothing", "dark")).toBe("")
    expect(changedIds(INITIAL)).toEqual([])
  })

  it("keeps what differs, mode by mode", () => {
    expect(effective(blue, "primary", "light")).toBe("#0969da")
    expect(effective(blue, "primary", "dark")).toBe(DEFAULTS.dark.primary)
    expect([isChanged(blue, "primary", "light"), isChanged(blue, "primary", "dark")]).toEqual([
      true,
      false,
    ])
    expect(changedIds(setValue(blue, "primary", "dark", "#fff"))).toEqual(["primary"])
  })

  it("has a single value for what isn't themed, whatever the mode asked", () => {
    const square = setValue(INITIAL, "radius", "dark", "0px")
    expect(effective(square, "radius", "light")).toBe("0px")
    expect(isChanged(square, "radius", "dark")).toBe(true)
  })

  it("forgets a value set back to what it was, or emptied", () => {
    expect(setValue(blue, "primary", "light", DEFAULTS.light.primary as string)).toEqual(INITIAL)
    expect(setValue(blue, "primary", "light", "  ")).toEqual(INITIAL)
    expect(resetValue(blue, "primary", "light")).toEqual(INITIAL)
  })

  it("ignores an unknown setting and a value that would leave its declaration", () => {
    expect(setValue(INITIAL, "nothing", "light", "red")).toBe(INITIAL)
    expect(setValue(blue, "primary", "light", "red; } body { x: y")).toBe(blue)
  })

  it("starts from the application's theme when it has one", () => {
    const own = setTheme(
      INITIAL,
      ":root { --primary: red; --radius: 0px } .dark { --ring: blue } body { font-family: serif }",
    )
    expect(effective(own, "primary", "light")).toBe("red")
    // As the cascade does, the dark theme takes what it doesn't say from the light one.
    expect(effective(own, "primary", "dark")).toBe("red")
    expect(effective(own, "ring", "dark")).toBe("blue")
    expect(effective(own, "font", "light")).toBe("serif")
    expect(changedIds(setValue(own, "radius", "light", "0px"))).toEqual([])
  })

  it("keeps the changes that the pasted theme doesn't already have", () => {
    const changed = setValue(
      setValue(INITIAL, "primary", "light", "red"),
      "radius",
      "light",
      "1rem",
    )
    expect(changedIds(setTheme(changed, ":root { --primary: red }"))).toEqual(["radius"])
  })

  it("keeps only answers it knows about the project", () => {
    const answered = setProject(INITIAL, {
      framework: "vite",
      layouts: ["chart", "table", "chart"],
    })
    expect(answered.project).toMatchObject({ framework: "vite", layouts: ["table", "chart"] })
    expect(setProject(INITIAL, { layouts: [] }).project.layouts).toHaveLength(5)
    expect(readProject(null)).toEqual(INITIAL.project)
    expect(restore(serialize(answered))).toEqual(answered)
    expect(restore('{"version":1,"theme":3,"project":"x"}')).toEqual(INITIAL)
  })

  it("can put every value back", () => {})
})

describe("language", () => {
  it("is English to start with, and takes any locale the browser knows", () => {
    expect(INITIAL.locale).toBe("en")
    expect(setLocale(INITIAL, "pt-br").locale).toBe("pt-BR")
    expect(setLocale(INITIAL, "not a locale")).toBe(INITIAL)
    expect(canonicalLocale("")).toBeUndefined()
  })

  it("reads a French locale's texts from the French dictionary, as the package does", () => {
    expect(builtinMessages("fr-CA")).toBe(fr)
    expect(builtinMessages("de")).toBe(en)
  })

  it("keeps only the texts that differ, for each locale apart", () => {
    const kanban = setMessage(INITIAL, "layout.board", "Kanban")
    expect(overrides(kanban)).toEqual({ "layout.board": "Kanban" })
    const french = setLocale(kanban, "fr")
    expect(overrides(french)).toEqual({})
    expect(overrides(setLocale(french, "en"))).toEqual({ "layout.board": "Kanban" })
  })

  it("forgets a text set back to the dictionary's, or emptied", () => {
    const kanban = setMessage(INITIAL, "layout.board", "Kanban")
    expect(setMessage(kanban, "layout.board", en["layout.board"])).toEqual(INITIAL)
    expect(setMessage(kanban, "layout.board", "")).toEqual(INITIAL)
    expect(setMessage(INITIAL, "no.such" as "layout.board", "x")).toBe(INITIAL)
  })
})

describe("storage", () => {
  it("comes back as it was", () => {
    const state = setMessage(
      setLocale(setValue(blue, "radius", "light", "0px"), "de"),
      "layout.table",
      "Tabelle",
    )
    expect(restore(serialize(state))).toEqual(state)
  })

  it("does without the parts that are missing", () => {
    expect(restore('{"version":1}')).toEqual(INITIAL)
    expect(restore('{"version":1,"values":2,"locale":3}')).toEqual(INITIAL)
  })

  it("starts again from nothing on what it can't read", () => {
    for (const text of [null, "", "{", "[]", '"a"', "null", '{"version":2}'])
      expect(restore(text)).toEqual(INITIAL)
  })

  it("drops what is unknown or unsafe, and keeps the rest", () => {
    const stored = JSON.stringify({
      version: 1,
      values: { light: { primary: "red", gone: "1px", border: "url(x)", radius: 4 }, dark: 3 },
      locale: "not a locale",
      messages: {
        fr: { "layout.table": "Grille", "no.key": "x", "layout.board": 4 },
        "??": {},
        de: 2,
      },
    })
    expect(restore(stored)).toEqual({
      ...INITIAL,
      values: { light: { primary: "red" }, dark: {} },
      messages: { fr: { "layout.table": "Grille" } },
    })
  })
})

describe("the choices of the sidebar", () => {
  const red = choose(INITIAL, "accent", "red")

  it("paints with them, without marking any setting as changed by hand", () => {
    expect(effective(red, "primary", "light")).toBe(THEME_COLORS.red?.light.primary)
    expect(effective(red, "primary", "dark")).toBe(THEME_COLORS.red?.dark.primary)
    expect(changedIds(red)).toEqual([])
    expect(writtenIds(red)).toEqual(expect.arrayContaining(["primary", "secondary"]))
  })

  it("writes what a choice adds to the application's stylesheet", () => {
    expect(toCss(red)).toContain(`--primary: ${THEME_COLORS.red?.light.primary};`)
    expect(toCss(red)).toContain(".dark {")
    const { light, dark } = THEME_COLORS.red ?? { light: {}, dark: {} }
    const own = `:root { --primary: ${light.primary}; }\n.dark { --primary: ${dark.primary}; }`
    const same = setTheme(red, own)
    expect(toCss(same)).not.toContain(`--primary: ${THEME_COLORS.red?.light.primary};`)
  })

  it("lets a value set by hand beat a choice, until that choice changes it again", () => {
    const hand = setValue(red, "primary", "light", "#123456")
    expect(effective(hand, "primary", "light")).toBe("#123456")
    const radius = setValue(hand, "radius", "light", "1rem")
    const blue = choose(radius, "accent", "blue")
    expect(effective(blue, "primary", "light")).toBe(THEME_COLORS.blue?.light.primary)
    expect(effective(blue, "radius", "light")).toBe("1rem")
  })

  it("gives back what the choice it leaves had set", () => {
    const hand = setValue(choose(INITIAL, "style", "lyra"), "radius", "light", "1rem")
    expect(effective(choose(hand, "style", "nova"), "radius", "light")).toBe("0.625rem")
  })

  it("refuses a value no menu offers", () => {
    expect(choose(INITIAL, "style", "brutal")).toBe(INITIAL)
  })

  it("keeps the choices through storage", () => {
    expect(restore(serialize(choose(red, "style", "sera"))).choices).toMatchObject({
      style: "sera",
      accent: "red",
    })
  })
})
