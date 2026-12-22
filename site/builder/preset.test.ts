import { decodePreset, encodePreset } from "shadcn/preset"
import { describe, expect, it } from "vitest"
import { choiceValues, DEFAULT_CHOICES, OPTIONS, readChoices } from "./choices"
import { DEFAULT_FIELDS } from "./generate/fields"
import { CODE_TABLES, fromShadcn, linkOf, presetCode, readPreset, shadcnCode } from "./preset"
import { encodeShare } from "./share"
import { shuffle } from "./shuffle"
import {
  type BuilderState,
  choose,
  INITIAL,
  setData,
  setMessage,
  setProject,
  setValue,
} from "./state"
import { STYLES } from "./styles"

const seeded = (seed: number) => () => {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

const open = async (text: string, over: BuilderState = INITIAL) => {
  const read = await readPreset(text, over)
  if ("error" in read) throw new Error(read.error)
  return read.state
}

describe("the preset code", () => {
  it("has a frozen place for every option of every menu", () => {
    for (const [key, table] of Object.entries(CODE_TABLES))
      expect([...table].sort()).toEqual([...OPTIONS[key as keyof typeof OPTIONS]].sort())
  })

  it("never changes what a code already given means", async () => {
    expect(await presetCode(INITIAL)).toBe("d0")
    const chosen = choose(choose(INITIAL, "style", "lyra"), "accent", "red")
    expect((await open(await presetCode(chosen))).choices).toEqual(chosen.choices)
    expect((await open("d1")).choices).toEqual({ ...DEFAULT_CHOICES, style: "vega" })
  })

  it("stays short while only the selectors are touched", async () => {
    const random = seeded(5)
    for (let i = 0; i < 100; i++) {
      const state = shuffle(INITIAL, random)
      const code = await presetCode(state)
      expect(code).toMatch(/^d[0-9A-Za-z]{1,8}$/)
      expect(await open(code)).toEqual(state)
    }
  })

  it("carries all the rest of a configuration behind the dot", async () => {
    const random = seeded(9)
    for (let i = 0; i < 10; i++) {
      let state = shuffle(INITIAL, random)
      state = setValue(state, "radius", "light", `${i}px`)
      state = setMessage(state, "layout.table", `Liste ${i}`)
      state = setProject(state, { framework: "vite", dark: "media" })
      const code = await presetCode(state)
      expect(code).toMatch(/^d[0-9A-Za-z]+\.[\w-]+$/)
      expect(await open(code)).toEqual(state)
    }
  })

  it("changes the look only, when the code carries only a look", async () => {
    const mine = setValue(
      setMessage(INITIAL, "layout.table", "Liste"),
      "primary",
      "light",
      "#123456",
    )
    const next = await open("d1", mine)
    expect(next.messages).toEqual(mine.messages)
    expect(next.values).toEqual(INITIAL.values)
  })

  it("is found in what was copied around it", async () => {
    for (const text of ["  d1 ", "--preset d1", "https://example.org/builder/#p=d1"])
      expect((await open(text)).choices.style).toBe("vega")
  })

  it("says what is wrong with a code", async () => {
    const error = async (text: string) => readPreset(text, INITIAL)
    expect(await error("z12")).toEqual({ error: "version" })
    expect(await error("")).toEqual({ error: "invalid" })
    expect(await error("d!!")).toEqual({ error: "invalid" })
    expect(await error("dzzzzzzzzzz")).toEqual({ error: "invalid" })
    expect(await error("d1.notdeflate")).toEqual({ error: "invalid" })
    expect(await error("b!")).toEqual({ error: "invalid" })
  })

  it("never carries the rows of the application", async () => {
    const state = setData(INITIAL, { fields: DEFAULT_FIELDS, sample: [{ title: "secret" }] })
    expect(state.data?.sample).toHaveLength(1)
    const code = await presetCode(state)
    expect(code).toContain(await encodeShare(state))
    expect((await open(code)).data?.sample).toEqual([])
  })
})

describe("shadcn's codes", () => {
  it("is written as shadcn reads it", () => {
    for (const s of STYLES) {
      const read = decodePreset(shadcnCode({ ...DEFAULT_CHOICES, style: s.id, accent: "red" }))
      expect(read).toMatchObject({ style: s.id, theme: "red", iconLibrary: "lucide" })
    }
    expect(decodePreset(shadcnCode({ ...DEFAULT_CHOICES, style: "lyra" }))?.font).toBe(
      "jetbrains-mono",
    )
  })

  it("names a base color shadcn hasn't by its neutral", () => {
    const read = decodePreset(shadcnCode({ ...DEFAULT_CHOICES, baseColor: "slate" }))
    expect(read).toMatchObject({ baseColor: "neutral", theme: "neutral" })
  })

  it("sets the selectors from a code of theirs", async () => {
    const theirs = encodePreset({
      style: "sera",
      baseColor: "taupe",
      theme: "red",
      chartColor: "blue",
      font: "lora",
      fontHeading: "inter",
      radius: "large",
    })
    expect((await open(theirs)).choices).toEqual({
      style: "sera",
      baseColor: "taupe",
      accent: "red",
      chart: "blue",
      font: "lora",
      heading: "inter",
      radius: "large",
    })
  })

  it("leaves unset what their code leaves to the style", () => {
    expect(fromShadcn(shadcnCode(DEFAULT_CHOICES))).toEqual(DEFAULT_CHOICES)
    const lyra = { ...DEFAULT_CHOICES, style: "lyra", baseColor: "stone" }
    expect(fromShadcn(shadcnCode(lyra))).toEqual(lyra)
    expect(choiceValues(lyra).light.font).toContain("JetBrains")
  })

  it("reads their older codes, which had no chart color nor heading font", () => {
    expect(fromShadcn("a0")).toEqual({ ...DEFAULT_CHOICES, chart: "blue", font: "inter" })
    // `red` has no color of its own for charts: its own.
    const red = encodePreset({ theme: "red", chartColor: "red" }).slice(1)
    expect(fromShadcn(`a${red}`)).toMatchObject({ accent: "red", chart: "" })
  })

  it("takes the first option for a place their lists don't have", () => {
    expect(readChoices(fromShadcn("bzzzzzzzzzz"))).toEqual(fromShadcn("bzzzzzzzzzz"))
  })
})

describe("a link", () => {
  it("carries the code after the #, in place of what was there", async () => {
    const state = choose(INITIAL, "style", "vega")
    expect(await linkOf("https://x.test/builder/?a=1#old", state)).toBe(
      "https://x.test/builder/#p=d1",
    )
  })
})
