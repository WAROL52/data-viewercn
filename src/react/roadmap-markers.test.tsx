import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { createMemoryUrlAdapter, type Fields } from "../model/index.ts"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"

const fields: Fields = {
  title: { type: "text", label: "Title" },
  team: { type: "select", label: "Team", options: [{ value: "a" }, { value: "b" }] },
  start: { type: "date", label: "Start" },
  end: { type: "date", label: "End" },
  due: { type: "date", label: "Due" },
}

const items = [
  { id: 1, title: "Login", team: "a", start: "2026-03-01", end: "2026-03-10", due: "2026-03-12" },
  { id: 2, title: "Cart", team: "b", start: "2026-03-01", end: "2026-03-05", due: null },
  { id: 3, title: "Idea", team: "b", start: null, end: null, due: "2026-03-20" },
  { id: 4, title: "Exam", team: "b", start: null, end: null, due: "2026-03-01" },
  { id: 5, title: "Demo", team: "b", start: "2026-03-18", end: "2026-03-18", due: null },
]

const lit = () => document.querySelectorAll(".dv-gantt-marker[data-hot]").length
const card = () => screen.findByRole("dialog")
const gone = () => waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
/** The items a card lists, as they are named. */
const names = (of: HTMLElement) =>
  within(of)
    .getAllByRole("button")
    .map((item) => item.getAttribute("aria-label"))

function setup(query = "markers=start,due") {
  const adapter = createMemoryUrlAdapter(`layout=roadmap&${query}`)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  const chart = () => document.querySelector("[data-slot=roadmap]") as HTMLElement
  const row = (title: string) =>
    within(chart()).getByRole("button", { name: title }).closest(".dv-gantt-row") as HTMLElement
  /** jsdom lays nothing out: says how far down a row is. */
  const place = (title: string, top: number) => {
    row(title).getBoundingClientRect = () => ({ top }) as DOMRect
  }
  const flag = (name: RegExp) => screen.getByRole("button", { name })
  return { user, adapter, chart, row, place, flag }
}

test("a marker scrolls down to its item and points it out", async () => {
  const { user, chart, row, place, flag } = setup()
  place("Idea", 500)
  await user.click(flag(/^Due, Mar 20, 2026: Idea$/))
  expect(chart().scrollTop).toBe(500)
  expect(chart().hasAttribute("data-glide")).toBe(true)
  expect(row("Idea").hasAttribute("data-found")).toBe(true)
  row("Idea").dispatchEvent(new Event("animationend", { bubbles: true }))
  expect(row("Idea").hasAttribute("data-found")).toBe(false)
})

test("a marker of several items lists them, each a way to its row", async () => {
  const { user, chart, row, place, flag } = setup()
  place("Cart", 300)
  await user.click(flag(/^Start, Mar 1, 2026: Login, Cart; Due, Mar 1, 2026: Exam$/))
  await user.click(await within(await card()).findByRole("button", { name: /^Cart/ }))
  expect(chart().scrollTop).toBe(300)
  expect(row("Cart").hasAttribute("data-found")).toBe(true)
  // Arrived, the card closes.
  await gone()
})

test("resting on a marker lists its items, saying which way each is", async () => {
  const { user, chart, row, place, flag } = setup("markers=start,due")
  // The window of the timeline runs from 0 to 600, under a scale 50 high.
  chart().getBoundingClientRect = () => ({ top: 0, bottom: 600 }) as DOMRect
  const span = (title: string, top: number) => {
    row(title).getBoundingClientRect = () => ({ top, bottom: top + 36 }) as DOMRect
  }
  span("Login", -200)
  span("Cart", 100)
  span("Exam", 900)
  const day = flag(/^Start, Mar 1, /)
  await user.hover(day)
  expect(names(await card())).toEqual(["Login, above", "Cart", "Exam, below"])
  // Resting moves no focus.
  expect(document.activeElement === document.body).toBe(true)
  place("Exam", 900)
  await user.click(within(await card()).getByRole("button", { name: /^Exam/ }))
  expect(row("Exam").hasAttribute("data-found")).toBe(true)
  await gone()
})

test("a marker of one item goes there on a press, and its card closes once there", async () => {
  const { user, chart, row, flag } = setup()
  await user.hover(flag(/^Due, Mar 20, 2026: Idea$/))
  await card()
  await user.click(flag(/^Due, Mar 20, 2026: Idea$/))
  expect(row("Idea").hasAttribute("data-found")).toBe(true)
  // A second press, with the card there, leaves it as it is.
  await user.click(flag(/^Due, Mar 20, 2026: Idea$/))
  expect(screen.queryByRole("dialog") === null).toBe(false)
  // Still scrolling: the card waits for the last move.
  chart().dispatchEvent(new Event("scroll"))
  expect(screen.queryByRole("dialog") === null).toBe(false)
  await gone()
})

test("the fields marking a same day share one flag", async () => {
  const { user, chart, row, place, flag } = setup("markers=start,end")
  // One item on a day, both its start and its end: a click goes straight to it.
  place("Demo", 200)
  await user.click(flag(/^Start, Mar 18, 2026: Demo; End, Mar 18, 2026: Demo$/))
  expect(row("Demo").hasAttribute("data-found")).toBe(true)
  expect(chart().scrollTop).toBe(200)
  expect(row("Demo").hasAttribute("data-found")).toBe(true)
})

test("a marker opens the folded group of its item", async () => {
  const { user, adapter, row, flag } = setup("markers=due&group=team&closed=b")
  await user.click(flag(/^Due, Mar 20, 2026: Idea$/))
  await waitFor(() => expect(row("Idea").hasAttribute("data-found")).toBe(true))
  expect(adapter.read().get("closed")).toBeNull()
})

test("pointing a marker lights its line, for as long as its card shows", async () => {
  const { user, flag } = setup()
  await user.hover(flag(/^Due, Mar 20/))
  expect(lit()).toBe(1)
  expect((await card()).textContent).toContain("Idea")
  await user.click(document.body)
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
  // The flag may get focus back, which lights the line until focus moves on.
  await user.tab()
  expect(lit()).toBe(0)
})

test("a card kept open by a press gives way to the next one", async () => {
  const { user, flag } = setup("markers=start,due")
  await user.click(flag(/^Start, Mar 1, /))
  await card()
  await user.hover(flag(/^Due, Mar 20/))
  await waitFor(() => {
    const open = screen.getAllByRole("dialog")
    expect(open.map((card) => card.querySelector("h2")?.textContent)).toEqual(["Mar 20, 2026"])
  })
  // One line only is lit: the card that gave way loses its own.
  await waitFor(() => expect(lit()).toBe(1))
})

test("a flag shows how many items its day marks", () => {
  const { flag } = setup("markers=start,end,due")
  expect(flag(/^Start, Mar 1, /).textContent).toBe("3")
  // The same item's start and end count once.
  expect(flag(/^Start, Mar 18, /).textContent).toBe("1")
})

test("the markers are one tab stop, the arrows going between them", async () => {
  const { user, flag } = setup()
  const first = flag(/^Start, Mar 1, /)
  const second = flag(/^Due, Mar 12/)
  expect([first.tabIndex, second.tabIndex]).toEqual([0, -1])
  first.focus()
  expect(lit()).toBe(1)
  await user.keyboard("{ArrowRight}")
  expect(document.activeElement === second).toBe(true)
  await user.tab()
  expect(lit()).toBe(0)
})
