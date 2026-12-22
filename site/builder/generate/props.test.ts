import { describe, expect, it } from "vitest"
import { INITIAL, setLocale, setMessage } from "../state"
import { toProps } from "./props"

describe("toProps", () => {
  it("is empty for English as it is", () => {
    expect(toProps(INITIAL)).toBe("")
  })

  it("only asks for a locale when that is all that changes", () => {
    expect(toProps(setLocale(INITIAL, "fr"))).toBe(
      '<DataViewer\n  locale="fr"\n  // … vos autres props\n/>\n',
    )
  })

  it("lists the changed texts, escaped, in the order of the dictionary", () => {
    let state = setMessage(INITIAL, "layout.board", 'Le "Kanban"')
    state = setMessage(state, "layout.table", "Grille")
    expect(toProps(state)).toBe(
      'import type { Messages } from "@/data-viewercn/model/i18n"\n\nconst messages: Partial<Messages> = {\n  "layout.table": "Grille",\n  "layout.board": "Le \\"Kanban\\"",\n}\n\n<DataViewer\n  messages={messages}\n  // … vos autres props\n/>\n',
    )
  })
})
