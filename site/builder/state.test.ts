import { describe, expect, it } from "vitest"
import { en, fr } from "../../src/model/i18n"
import {
  builtinMessages,
  canonicalLocale,
  changedIds,
  DEFAULTS,
  effective,
  INITIAL,
  isChanged,
  overrides,
  resetAll,
  resetValue,
  restore,
  serialize,
  setLocale,
  setMessage,
  setValue,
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

  it("starts from another base when given one", () => {
    const base = { ...DEFAULTS, light: { ...DEFAULTS.light, primary: "red" } }
    expect(effective(INITIAL, "primary", "light", base)).toBe("red")
    expect(changedIds(setValue(INITIAL, "primary", "light", "red", base))).toEqual([])
  })

  it("can put every value back", () => {
    expect(resetAll(setLocale(blue, "fr"))).toEqual(setLocale(INITIAL, "fr"))
  })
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
