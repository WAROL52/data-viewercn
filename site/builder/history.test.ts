import { describe, expect, it } from "vitest"
import { historyOf, record, redo, undo } from "./history"
import { INITIAL, setLocale, setValue } from "./state"

const red = setValue(INITIAL, "primary", "light", "red")
const redder = setValue(INITIAL, "primary", "light", "#f00")
const french = setLocale(red, "fr")

describe("history", () => {
  it("goes back and forth", () => {
    let history = record(record(historyOf(INITIAL), red, 0), french, 5000)
    history = undo(history)
    expect(history.present).toBe(red)
    history = undo(undo(history))
    expect(history.present).toBe(INITIAL)
    expect(redo(redo(redo(history))).present).toBe(french)
  })

  it("forgets what was undone once something else is done", () => {
    const history = record(undo(record(historyOf(INITIAL), red, 0)), french, 0)
    expect(history.future).toEqual([])
    expect(undo(history).present).toBe(INITIAL)
  })

  it("takes a run of changes to one thing as one step", () => {
    const slid = record(record(historyOf(INITIAL), red, 0), redder, 200)
    expect(undo(slid).present).toBe(INITIAL)
    // Later, or of something else, is another step.
    expect(undo(record(record(historyOf(INITIAL), red, 0), redder, 2000)).present).toBe(red)
    expect(undo(record(record(historyOf(INITIAL), red, 0), french, 200)).present).toBe(red)
    // Right after going back too.
    const back = undo(record(record(historyOf(INITIAL), red, 0), redder, 5000))
    expect(undo(record(back, redder, 5001)).present).toBe(red)
  })

  it("never merges an action on several things, however quick", () => {
    const both = setValue(red, "ring", "light", "red")
    const history = record(record(historyOf(INITIAL), both, 0), INITIAL, 10)
    expect(undo(history).present).toBe(both)
  })

  it("keeps a bounded past, and ignores no change at all", () => {
    let history = historyOf(INITIAL)
    for (let i = 0; i < 200; i++)
      history = record(history, setLocale(INITIAL, i % 2 ? "fr" : "de"), i * 5000)
    expect(history.past).toHaveLength(100)
    expect(record(history, history.present, 0)).toBe(history)
    expect(undo(historyOf(INITIAL)).present).toBe(INITIAL)
    expect(redo(historyOf(INITIAL)).present).toBe(INITIAL)
  })
})
