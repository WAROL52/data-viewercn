import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { items } from "../../playground/lib/demo-data"
import { chartReady } from "../../src/test/chart-ready"
import { configMessage, type View } from "../builder/protocol"
import {
  INITIAL,
  serialize,
  setData,
  setLocale,
  setMessage,
  setStart,
  setValue,
} from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Preview } from "./preview"

beforeAll(chartReady, 90_000)

const root = document.documentElement
const parent = { postMessage: vi.fn() } as unknown as Window

describe("framed by the builder", () => {
  beforeEach(() => vi.spyOn(window, "parent", "get").mockReturnValue(parent))
  afterEach(() => vi.restoreAllMocks())

  const post = async (data: unknown, source: unknown = parent, origin = location.origin) =>
    act(async () => {
      const event = new MessageEvent("message", { data, origin })
      Object.defineProperty(event, "source", { value: source })
      window.dispatchEvent(event)
    })
  const config = (view: View = "table", mode: "light" | "dark" = "light", state = INITIAL) =>
    configMessage(state, mode, view)

  it("says it is ready, then draws what it is sent", async () => {
    render(<Preview />)
    expect(parent.postMessage).toHaveBeenCalledWith(
      { source: "dv-preview", version: 1 },
      location.origin,
    )
    expect(screen.getByRole("status").textContent).toContain("Chargement")
    await post(config("table", "dark", setValue(INITIAL, "primary", "dark", "#123456")))
    expect(screen.getByRole("grid") === null).toBe(false)
    expect(document.querySelector("style[data-preview]")?.textContent).toContain(
      "--primary: #123456;",
    )
    expect([root.classList.contains("dark"), root.classList.contains("light")]).toEqual([
      true,
      false,
    ])
    await post(config("table", "light"))
    expect([root.classList.contains("dark"), root.classList.contains("light")]).toEqual([
      false,
      true,
    ])
  })

  it("changes layout and language without starting again", async () => {
    const error = vi.spyOn(console, "error")
    render(<Preview />)
    await post(config("table"))
    await post(
      config("board", "light", setMessage(setLocale(INITIAL, "fr"), "layout.board", "Colonnes")),
    )
    expect(screen.getByRole("group", { name: "Colonnes" }) === null).toBe(false)
    expect(root.lang).toBe("fr")
    expect(error).not.toHaveBeenCalled()
  })

  it("can be edited and can save views, without keeping anything", async () => {
    const user = userEvent.setup()
    render(<Preview />)
    await post(config("board"))
    const agent = createAgent()
    // A card is moved by its id to a column and a place; the two are joined as the board does.
    const done = [String.fromCharCode(31), "Done"].join("")
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: "Board", action: "move", args: [String(items[0]?.id), done, 0] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    await user.click(screen.getByRole("button", { name: "New view" }))
    await user.click(screen.getAllByRole("menuitem")[0] as HTMLElement)
    await waitFor(() => expect(screen.getAllByRole("tab").length).toBeGreaterThan(0))
    expect(localStorage.length).toBe(0)
  })

  it("draws charts, again with each theme", async () => {
    render(<Preview />)
    await post(config("chart"))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="chart-drawing"] svg') === null).toBe(false),
    )
    await post(config("chart", "dark"))
    expect(screen.getByRole("group", { name: "Column" }) === null).toBe(false)
  })

  it("draws the application's fields, from its start view, and says what is shown", async () => {
    const state = setStart(
      setData(INITIAL, {
        fields: {
          name: { type: "text", label: "Name" },
          stage: { type: "select", label: "Stage", options: [{ value: "New" }, { value: "Won" }] },
        },
        sample: [{ id: 1, name: "Acme", stage: "Won" }],
      }),
      "group=stage",
    )
    render(<Preview />)
    await post(config("table", "light", state))
    expect(screen.getByRole("grid").textContent).toContain("Acme")
    const shown = () =>
      vi
        .mocked(parent.postMessage)
        .mock.calls.map(([data]) => (data as { query?: string }).query)
        .filter((query) => query !== undefined)
        .at(-1)
    expect(shown()).toBe("group=stage")
    // Another view keeps how this one was arranged.
    await post(config("board", "light", state))
    expect(shown()).toBe("layout=board&group=stage")
    expect(screen.getByRole("group", { name: "Board" }).textContent).toContain("Won")
    // Back to the package's own.
    await post(config("table", "light", setStart(state, "")))
    expect(shown()).toBe("")
  })

  it("listens to the page that frames it, and to it only", async () => {
    render(<Preview />)
    await post(config(), {})
    await post(config(), parent, "https://elsewhere.example")
    await post({ source: "other" })
    expect(screen.queryByRole("grid") === null).toBe(true)
  })
})

describe("opened alone", () => {
  afterEach(() => {
    localStorage.clear()
    history.replaceState(null, "", "/")
  })

  it("draws what the builder left in this browser, and follows it", async () => {
    localStorage.setItem(STORAGE_KEY, serialize(setValue(INITIAL, "primary", "light", "#123456")))
    history.replaceState(null, "", "/?view=board")
    await act(async () => void render(<Preview />))
    expect(screen.getByRole("group", { name: "Board" }) === null).toBe(false)
    expect(document.querySelector("style[data-preview]")?.textContent).toContain("#123456")
    localStorage.setItem(STORAGE_KEY, serialize(setValue(INITIAL, "primary", "light", "#654321")))
    act(() => void window.dispatchEvent(new StorageEvent("storage")))
    expect(document.querySelector("style[data-preview]")?.textContent).toContain("#654321")
  })

  it("is dark when the system is, on a table unless asked", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("dark"),
      addEventListener() {},
      removeEventListener() {},
    }))
    await act(async () => void render(<Preview />))
    expect(screen.getByRole("grid") === null).toBe(false)
    expect(root.classList.contains("dark")).toBe(true)
    vi.unstubAllGlobals()
  })
})
