import { describe, expect, it } from "vitest"
import { searchMessages } from "./search"
import { INITIAL, setLocale, setMessage } from "./state"

describe("searchMessages", () => {
  it("lists every key without a question", () => {
    expect(searchMessages(INITIAL).length).toBeGreaterThan(300)
  })

  it("looks in the key, in the built-in text and in the changed one, accents aside", () => {
    expect(searchMessages(INITIAL, { query: "layout.bo" })).toEqual(["layout.board"])
    expect(
      searchMessages(setLocale(INITIAL, "fr"), { query: "enregistrees" }).length,
    ).toBeGreaterThan(0)
    const changed = setMessage(INITIAL, "layout.board", "Kanban")
    expect(searchMessages(changed, { query: "KANBAN" })).toEqual(["layout.board"])
  })

  it("narrows to a family, or to what was changed", () => {
    expect(searchMessages(INITIAL, { group: "agg" })).toHaveLength(5)
    const changed = setMessage(INITIAL, "layout.board", "Kanban")
    expect(searchMessages(changed, { changedOnly: true })).toEqual(["layout.board"])
    expect(searchMessages(changed, { changedOnly: true, group: "agg" })).toEqual([])
  })
})
