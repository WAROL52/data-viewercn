import { describe, expect, it } from "vitest"
import { OPTIONS, readChoices } from "./choices"
import { shuffle } from "./shuffle"
import { INITIAL, setMessage, setValue } from "./state"

/** A repeatable random: the same seed, the same draws. */
const seeded = (seed: number) => () => {
  seed = (seed * 48271) % 2147483647
  return seed / 2147483647
}

describe("shuffle", () => {
  it("only draws what the menus offer, and draws differently", () => {
    const random = seeded(7)
    const drawn = Array.from({ length: 200 }, () => shuffle(INITIAL, random).choices)
    for (const choices of drawn) expect(readChoices(choices)).toEqual(choices)
    expect(new Set(drawn.map((c) => c.style)).size).toBe(OPTIONS.style.length)
  })

  it("keeps a chart in the colors of the theme", () => {
    const random = seeded(3)
    for (let i = 0; i < 100; i++) {
      const { accent, chart, baseColor } = shuffle(INITIAL, random).choices
      expect(["", accent || baseColor]).toContain(chart)
    }
  })

  it("keeps a signature font with its style", () => {
    const random = seeded(11)
    for (let i = 0; i < 100; i++) {
      const { style, font, heading } = shuffle(INITIAL, random).choices
      if (style === "lyra" || style === "sera") expect([font, heading]).toEqual(["", ""])
    }
  })

  it("keeps what isn't a look, and forgets the colors set by hand", () => {
    const state = setValue(
      setMessage(INITIAL, "layout.table", "More"),
      "primary",
      "light",
      "#123456",
    )
    const next = shuffle(state, () => 0.99)
    expect(next.messages).toEqual(state.messages)
    expect(next.values.light.primary).toBeUndefined()
  })
})
