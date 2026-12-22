import { describe, expect, it } from "vitest"
import {
  configMessage,
  readConfig,
  readReady,
  readView,
  readyMessage,
  viewMessage,
} from "./protocol"
import { INITIAL, setData, setLocale, setMessage, setStart } from "./state"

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

  it("carries the application's fields, rows and start view", () => {
    expect(configMessage(INITIAL, "light", "table")).toMatchObject({ data: null, start: "" })
    const state = setStart(
      setData(INITIAL, { fields: { title: { type: "text" }, n: { type: "number" } }, sample: [] }),
      "layout=board",
    )
    const message = configMessage(state, "light", "table")
    expect(message.data?.items).toHaveLength(24)
    expect(message.start).toBe("layout=board")
    expect(readConfig(structuredClone(message))).toEqual(message)
    expect(readConfig({ ...message, data: { fields: {}, items: [] } })).toBeUndefined()
  })

  it("reads the view the preview is showing", () => {
    expect(readView(viewMessage("layout=board"))).toBe("layout=board")
    expect(readView(readyMessage())).toBeUndefined()
    expect(readReady(viewMessage(""))).toBe(false)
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
