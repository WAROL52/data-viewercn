import { describe, expect, it } from "vitest"
import { checkContrasts } from "../contrast"
import { INITIAL } from "../state"
import { isSafeValue } from "../values"
import { setting } from "."
import { applyPreset, PRESETS } from "./presets"

describe("presets", () => {
  it("only name settings, with values that may go in a stylesheet", () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length)
    for (const preset of PRESETS)
      for (const values of [preset.values.light, preset.values.dark ?? {}])
        for (const [id, value] of Object.entries(values)) {
          expect(setting(id), `${preset.id} names ${id}`).toBeDefined()
          expect(isSafeValue(value)).toBe(true)
        }
  })

  it("give a dark value to every color they set", () => {
    for (const preset of PRESETS)
      for (const id of Object.keys(preset.values.light))
        if (setting(id)?.themed) expect(preset.values.dark).toHaveProperty(id)
  })

  it("never make a contrast worse, and the strong one leaves none failing", () => {
    const before = new Set(checkContrasts(INITIAL).map((w) => `${w.id} ${w.against} ${w.mode}`))
    for (const preset of PRESETS)
      for (const warning of checkContrasts(applyPreset(INITIAL, preset.id)))
        expect(before).toContain(`${warning.id} ${warning.against} ${warning.mode}`)
    expect(checkContrasts(applyPreset(INITIAL, "contrast"))).toEqual([])
  })

  it("add up, and an unknown one changes nothing", () => {
    const both = applyPreset(applyPreset(INITIAL, "compact"), "blue")
    expect(both.values.light).toHaveProperty("table-head-height")
    expect(both.values.light).toHaveProperty("primary")
    expect(applyPreset(INITIAL, "nope")).toBe(INITIAL)
  })
})
