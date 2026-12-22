import { describe, expect, it } from "vitest"
import { configMessage, readConfig, readReady, readyMessage } from "./protocol"
import { INITIAL, setLocale, setMessage } from "./state"

describe("the preview's protocol", () => {
  it("sends the preview what it draws with", () => {
    const state = setMessage(setLocale(INITIAL, "fr"), "layout.board", "Colonnes")
    const message = configMessage(state, "dark", "chart")
    expect(message).toMatchObject({
      mode: "dark",
      view: "chart",
      locale: "fr",
      messages: { "layout.board": "Colonnes" },
    })
    expect(message.css).toContain("color-scheme: dark")
    expect(readConfig(structuredClone(message))).toEqual(message)
  })

  it("reads nothing else", () => {
    const message = configMessage(INITIAL, "light", "table")
    for (const other of [
      null,
      "x",
      {},
      { ...message, version: 2 },
      { ...message, view: "map" },
      readyMessage(),
    ])
      expect(readConfig(other)).toBeUndefined()
    expect(readReady(readyMessage())).toBe(true)
    expect(readReady(message)).toBe(false)
  })
})
