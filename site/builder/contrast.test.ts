import { describe, expect, it } from "vitest"
import { checkContrasts, resolveColor } from "./contrast"
import { INITIAL, setTheme, setValue } from "./state"

const find = (state: typeof INITIAL, id: string, mode: "light" | "dark") =>
  checkContrasts(state).filter((c) => c.id === id && c.mode === mode)

describe("checkContrasts", () => {
  it("reports the control edges of shadcn's neutral, which are under 3:1", () => {
    expect(find(INITIAL, "input", "light")[0]).toMatchObject({ against: "background", min: 3 })
    expect(find(INITIAL, "foreground", "light")).toEqual([])
  })

  it("follows a change, in its mode only", () => {
    const pale = setValue(INITIAL, "foreground", "light", "#ddd")
    expect(find(pale, "foreground", "light")[0]?.ratio).toBeLessThan(1.5)
    expect(find(pale, "foreground", "dark")).toEqual([])
  })

  it("lays a see-through background over the page of its mode", () => {
    const veiled = setValue(INITIAL, "background", "dark", "rgb(255 255 255 / 0%)")
    expect(find(veiled, "foreground", "dark")).toEqual([])
    const day = setValue(INITIAL, "background", "light", "transparent")
    expect(find(day, "foreground", "light")).toEqual([])
  })

  it("follows var(), with its fallback", () => {
    const state = setValue(INITIAL, "foreground", "light", "var(--background)")
    expect(find(state, "foreground", "light")[0]?.ratio).toBeCloseTo(1)
    expect(resolveColor(state, "var(--unknown, #000)", "light")).toEqual({ r: 0, g: 0, b: 0, a: 1 })
  })

  it("follows the application's own variables", () => {
    const state = setTheme(
      INITIAL,
      ":root { --brand: #fff; --foreground: var(--brand) } .dark { --brand: #000 }",
    )
    expect(find(state, "foreground", "light")[0]?.ratio).toBeCloseTo(1)
    expect(resolveColor(state, "var(--brand)", "dark")).toEqual({ r: 0, g: 0, b: 0, a: 1 })
  })

  it("says nothing of a color it can't read, or that names itself", () => {
    expect(resolveColor(INITIAL, "var(--unknown)", "light")).toBeUndefined()
    expect(resolveColor(INITIAL, "tomato", "light")).toBeUndefined()
    const loop = setValue(INITIAL, "background", "light", "var(--background)")
    expect(find(loop, "foreground", "light")).toEqual([])
    const odd = setValue(INITIAL, "foreground", "light", "tomato")
    expect(find(odd, "foreground", "light")).toEqual([])
  })
})
