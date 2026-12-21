import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { field, type Item } from "../model/fields.ts"
import { BoardView } from "./board.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
}
const many: Item[] = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  title: `Item ${i + 1}`,
  status: i < 60 ? "todo" : "done",
}))
/** Names a list of the board: its lane, then its column. */
const DONE = `${String.fromCharCode(31)}done`

/** The ends of columns being watched, to say they came into sight. */
let watched = new Map<Element, () => void>()
let lookedFrom: (IntersectionObserverInit | undefined)[] = []
class Watcher {
  private element: Element | undefined
  constructor(
    private seen: (entries: { isIntersecting: boolean }[]) => void,
    options?: IntersectionObserverInit,
  ) {
    lookedFrom.push(options)
  }
  observe(element: Element) {
    this.element = element
    watched.set(element, () => this.seen([{ isIntersecting: true }]))
  }
  disconnect() {
    watched.delete(this.element as Element)
  }
}
beforeEach(() => {
  watched = new Map()
  lookedFrom = []
  vi.stubGlobal("IntersectionObserver", Watcher)
})
afterEach(() => vi.unstubAllGlobals())

function Board() {
  const [items, setItems] = useState(many)
  return (
    <Harness
      fields={fields}
      items={items}
      onItemChange={(item, patch) =>
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
    >
      <BoardView />
    </Harness>
  )
}
const cards = () => screen.queryAllByRole("option").length
const card = (name: string) => screen.queryByRole("option", { name })
const see = () =>
  act(async () => {
    for (const seen of [...watched.values()]) seen()
  })
const move = (id: string) =>
  act(async () => {
    const result = await createAgent().act({
      steps: [{ ref: "Board", action: "move", args: [id, DONE, 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

test("each column shows its first cards, and more as its end comes into sight", async () => {
  render(<Board />)
  expect(cards()).toBe(24)
  // The head still counts them all.
  expect(screen.getByRole("group", { name: /To do/ }).textContent).toContain("60")
  await see()
  expect(cards()).toBe(82)
  await see()
  expect(cards()).toBe(100)
  expect(watched.size).toBe(0)
})

test("a card with the focus, or pressed, stays wherever it goes in a column", async () => {
  render(<Board />)
  await see()
  // Far down its column, and further than what the other one shows.
  act(() => (card("Item 40") as HTMLElement).focus())
  await move("40")
  expect(card("Item 40") === null).toBe(false)
  fireEvent.pointerDown(card("Item 41") as HTMLElement, { button: 0 })
  await move("41")
  expect(card("Item 41") === null).toBe(false)
})

test("End goes to the last card of the board, rendered or not", async () => {
  const user = userEvent.setup()
  render(<Board />)
  act(() => (card("Item 1") as HTMLElement).focus())
  await user.keyboard("{End}")
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Item 100")
})

test("the last card rendered, once focused, brings the next ones for the arrows", async () => {
  render(<Board />)
  expect(card("Item 13") === null).toBe(true)
  // Where the arrows go is by place on screen, which jsdom has not: the next card is there for them.
  act(() => (card("Item 12") as HTMLElement).focus())
  expect(card("Item 13") === null).toBe(false)
})

test("an end jumped over counts as seen: it looks from the board that scrolls", () => {
  const sheet = document.head.appendChild(document.createElement("style"))
  sheet.textContent = ".dv-board { overflow-y: auto }"
  render(<Board />)
  const options = lookedFrom.at(-1)
  expect((options as { root: Element }).root.classList.contains("dv-board")).toBe(true)
  // Far above the board is in sight too, so what a jump left behind is reported.
  expect(options?.rootMargin).toBe("1000000px 0px 200px 0px")
  sheet.remove()
})

test("without a way to watch the end of a column, every card is shown", () => {
  vi.stubGlobal("IntersectionObserver", undefined)
  render(<Board />)
  expect(cards()).toBe(100)
})

test("on the server the first cards are rendered", () => {
  const html = renderToString(<Board />)
  expect(html.match(/role="option"/g)?.length).toBe(24)
})
