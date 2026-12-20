import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, test } from "vitest"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { field, type Item } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"
import { Toolbar } from "./toolbar.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  team: field.select([{ value: "a", color: "#d97706" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
}
const items = [
  { id: 1, title: "Login", team: "a", points: 3, start: "2026-03-01", end: "2026-03-10" },
  { id: 2, title: "Cart", team: "b", points: 5, start: "2025-06-01", end: "2025-06-01" },
  { id: 3, title: "Idea", team: "a", points: 1, start: null, end: null },
]

// jsdom lays nothing out: the timeline shows 1200px beside 200px of titles.
const sizes = ["clientWidth", "offsetWidth", "scrollWidth"] as const
const before = sizes.map((key) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, key))
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get: () => 100000,
  })
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 1400,
  })
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get: () => 200,
  })
})
afterEach(() => {
  sizes.forEach((key, i) => {
    const was = before[i]
    if (was) Object.defineProperty(HTMLElement.prototype, key, was)
    else Reflect.deleteProperty(HTMLElement.prototype, key)
  })
})

function setup(query = "", children = <RoadmapView />, editable = true) {
  const adapter = createMemoryUrlAdapter(query)
  const user = userEvent.setup()
  const saved: unknown[] = []
  const archived: unknown[] = []
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={adapter}
      today="2026-03-10"
      {...(editable
        ? {
            onItemChange: (item: Item, patch: object) => void saved.push([item.id, patch]),
          }
        : {})}
      itemActions={(item) => (
        <DropdownMenuItem onSelect={() => archived.push(item.id)}>Archive</DropdownMenuItem>
      )}
    >
      {children}
    </Harness>,
  )
  const param = (key: string) => adapter.read().get(key)
  const chart = () => document.querySelector("[data-slot=roadmap]") as HTMLElement
  const choose = async (button: string | RegExp, role: string, name: string | RegExp) => {
    await user.click(screen.getByRole("button", { name: button }))
    await user.click(await screen.findByRole(role, { name }))
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu") === null).toBe(true))
  }
  return { user, saved, archived, param, chart, choose }
}

test("the timeline opens on today, and goes back, forward and to today", async () => {
  const { user, chart } = setup()
  const start = chart().scrollLeft
  expect(start).toBeGreaterThan(0)
  await user.click(screen.getByRole("button", { name: "Scroll back" }))
  expect(chart().scrollLeft).toBe(start - 960)
  await user.click(screen.getByRole("button", { name: "Scroll forward" }))
  await user.click(screen.getByRole("button", { name: "Scroll forward" }))
  expect(chart().scrollLeft).toBe(start + 960)
  await user.click(screen.getByRole("button", { name: "Today" }))
  expect(chart().scrollLeft).toBe(start)
})

test("a bar out of view is reached by the arrow on its row", async () => {
  const { user, chart } = setup()
  fireEvent.scroll(chart())
  // Cart is long before what shows; Login is in view.
  expect(screen.queryByRole("button", { name: "Scroll to Login" }) === null).toBe(true)
  const at = chart().scrollLeft
  await user.click(screen.getByRole("button", { name: "Scroll to Cart" }))
  expect(chart().scrollLeft).toBeLessThan(at)
  fireEvent.scroll(chart())
  await waitFor(() => expect(screen.getByRole("button", { name: "Scroll to Login" })).toBeTruthy())
})

test("an item without dates gets today's from its row, or the day pointed on the timeline", async () => {
  const { user, saved } = setup()
  await user.click(screen.getByRole("button", { name: "Set the dates of Idea" }))
  expect(saved).toEqual([[3, { start: "2026-03-10", end: "2026-03-10" }]])
  const track = document.querySelectorAll<HTMLElement>(
    "[data-slot=roadmap-track]",
  )[2] as HTMLElement
  track.getBoundingClientRect = () => new DOMRect(0, 0, 10000, 36)
  fireEvent.pointerMove(track, { clientX: 5000 })
  const ghost = track.querySelector("[data-slot=dv-ghost]") as HTMLElement
  expect(ghost.hidden).toBe(false)
  expect(ghost.textContent).toMatch(/^Add to \w{3} \d/)
  fireEvent.pointerDown(track, { clientX: 5000, button: 0, pointerId: 1, pointerType: "mouse" })
  fireEvent.pointerUp(document, { clientX: 5000, button: 0, pointerId: 1, pointerType: "mouse" })
  expect(saved).toHaveLength(2)
  fireEvent.pointerLeave(track)
  expect(ghost.hidden).toBe(true)
  // A row that has its bar draws no other.
  const full = document.querySelector<HTMLElement>("[data-slot=roadmap-track]") as HTMLElement
  full.getBoundingClientRect = () => new DOMRect(0, 0, 10000, 36)
  fireEvent.pointerDown(full, { clientX: 10, button: 0, pointerId: 1, pointerType: "mouse" })
  fireEvent.pointerUp(document, { clientX: 10, button: 0, pointerId: 1, pointerType: "mouse" })
  expect(saved).toHaveLength(2)
})

test("without onItemChange nothing sets a date", () => {
  setup("", <RoadmapView />, false)
  expect(screen.queryByRole("button", { name: "Set the dates of Idea" }) === null).toBe(true)
  expect(document.querySelector("[data-slot=dv-ghost]") === null).toBe(true)
})

test("groups are bands that fold, and Up and Down carry a bar to the next one", async () => {
  const { user, saved, param } = setup("group=team&agg=sum:points")
  const band = screen.getByRole("button", { name: /^a/ })
  expect(band.textContent).toContain("2 items")
  expect(band.textContent).toContain("Sum: 4")
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowUp}")
  expect(saved).toEqual([])
  await user.keyboard("{ArrowDown}")
  expect(saved).toEqual([[1, { team: "b" }]])
  await user.click(band)
  expect(param("closed")).toBe("a")
  expect(screen.queryByRole("group", { name: /^Login/ }) === null).toBe(true)
  await user.click(screen.getByRole("button", { name: /^a/ }))
  expect(param("closed")).toBeNull()
})

test("markers and two sorts are chosen over the timeline", async () => {
  const { param, choose } = setup()
  await choose("Markers", "menuitemcheckbox", "End")
  expect(param("markers")).toBe("end")
  const marks = screen.getByRole("toolbar", { name: "Markers" })
  expect(within(marks).queryByRole("button", { name: "End, Mar 10, 2026: Login" }) === null).toBe(
    false,
  )
  await choose("Markers", "menuitemcheckbox", "End")
  expect(param("markers")).toBeNull()
  await choose("Sort", "menuitemcheckbox", "Points")
  expect(param("sort")).toBe("points:asc")
  await choose("Points", "menuitemcheckbox", /^Title/)
  expect(param("sort")).toBe("points:asc,title:asc")
  await choose("Points, Title", "menuitemcheckbox", /^Points/)
  expect(param("sort")).toBe("points:desc,title:asc")
  await choose("Points, Title", "menuitemcheckbox", /^Points/)
  expect(param("sort")).toBe("title:asc")
  await choose("Title", "menuitem", "No sorting")
  expect(param("sort")).toBeNull()
})

test("the date fields and the zoom are chosen over the timeline", async () => {
  const { param, choose } = setup()
  await choose("Date fields", "menuitemradio", "No end date")
  expect(param("end")).toBe("-")
  await choose("Month", "menuitemradio", "Year")
  expect(param("zoom")).toBe("year")
  expect(screen.getByRole("button", { name: "Year" })).toBeTruthy()
})

test("the View menu offers the same, with truncated titles and date fields", async () => {
  const { user, param } = setup(
    "layout=roadmap",
    <>
      <Toolbar />
      <RoadmapView />
    </>,
  )
  await user.click(screen.getByRole("button", { name: "View" }))
  const rows = screen.getAllByRole("menuitem").map((i) => i.textContent)
  expect(rows).toEqual([
    "Group by:No grouping",
    "Markers:None",
    "Sort by:None",
    "Dates:Start, End",
    "Zoom level:Month",
    "Field sum:None",
    "Slice by:No slicing",
  ])
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Truncate titles" }))
  expect(param("titles")).toBe("full")
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Show date fields" }))
  expect(param("dates")).toBe("1")
  expect(document.querySelector(".dv-gantt-dates")?.textContent).toBe("Mar 1, 2026 – Mar 10, 2026")
  await user.click(screen.getByRole("menuitem", { name: /Markers/ }))
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "Start" }))
  expect(param("markers")).toBe("start")
  await user.keyboard("{Escape}{Escape}")
  await waitFor(() => expect(screen.queryByRole("menu") === null).toBe(true))
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(screen.getByRole("menuitem", { name: /Dates/ }))
  const starts = await screen.findByRole("group", { name: "Start date" })
  await user.click(within(starts).getByRole("menuitemradio", { name: "No start date" }))
  expect(param("start")).toBe("-")
})

test("titles shown whole go on several lines, in the same column", () => {
  const look = (query: string) => {
    setup(query)
    const root = document.querySelector<HTMLElement>('[data-slot="roadmap"]') as HTMLElement
    const title = screen.getByRole("button", { name: "Login" })
    const seen = {
      side: root.style.getPropertyValue("--dv-side"),
      wraps: root.hasAttribute("data-wrap"),
      cut: title.querySelector(".truncate") !== null,
    }
    cleanup()
    return seen
  }
  expect(look("layout=roadmap")).toEqual({ side: "22rem", wraps: false, cut: true })
  expect(look("layout=roadmap&titles=full")).toEqual({ side: "22rem", wraps: true, cut: false })
})

test("each row has the menu of its item", async () => {
  const { user, archived, param } = setup("dates=1")
  // A one-day item shows one date.
  expect([...document.querySelectorAll(".dv-gantt-dates")].map((e) => e.textContent)).toContain(
    "Jun 1, 2025",
  )
  await user.click(screen.getByRole("button", { name: "Actions for item 3" }))
  await user.click(await screen.findByRole("menuitem", { name: "Archive" }))
  expect(archived).toEqual([3])
  await user.click(screen.getByRole("button", { name: "Login" }))
  expect(param("item")).toBe("1")
})

test("only the days near what shows are drawn", () => {
  const { chart } = setup()
  const days = () =>
    [...document.querySelectorAll<HTMLElement>(".dv-gantt-tick")].map(
      (e) => e.style.insetInlineStart,
    )
  // Over a year of data, and a few weeks of it drawn on each side.
  expect(days().length).toBeLessThan(150)
  const first = days()[0]
  chart().scrollLeft = 0
  fireEvent.scroll(chart())
  return waitFor(() => expect(days()[0]).not.toBe(first))
})

test("without groups Up and Down change nothing, and a bar can be carried to the group without a value", async () => {
  const { user, saved } = setup()
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowDown}")
  expect(saved).toEqual([])
  cleanup()
  const carried: unknown[] = []
  render(
    <Harness
      fields={fields}
      items={[items[0] as Item, { id: 9, title: "Loose", team: null, start: "2026-03-02" }]}
      adapter={createMemoryUrlAdapter("group=team")}
      today="2026-03-10"
      onItemChange={(item: Item, patch: object) => void carried.push([item.id, patch])}
    >
      <RoadmapView />
    </Harness>,
  )
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowDown}")
  expect(carried).toEqual([[1, { team: null }]])
})

test("the server draws the roadmap with no arrow, not knowing yet what shows", () => {
  const html = renderToString(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("")} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  expect(html).toContain("dv-gantt-tick")
  expect(html).not.toContain("Scroll to ")
})

test("the buttons glide to a place; the first look and a new zoom are there at once", async () => {
  const { user, chart, choose } = setup()
  expect(chart().hasAttribute("data-glide")).toBe(false)
  await user.click(screen.getByRole("button", { name: "Scroll back" }))
  expect(chart().hasAttribute("data-glide")).toBe(true)
  await choose("Month", "menuitemradio", "Week")
  expect(chart().hasAttribute("data-glide")).toBe(false)
})

test("presses made while the timeline is still gliding add up", async () => {
  const { user, chart } = setup()
  const start = chart().scrollLeft
  const back = screen.getByRole("button", { name: "Scroll back" })
  await user.click(back)
  // Half way there.
  chart().scrollLeft = start - 400
  fireEvent.click(back)
  expect(chart().scrollLeft).toBe(start - 1920)
  // Once it has arrived, or the reader has taken over, the next press starts from what shows.
  for (const over of [
    () => fireEvent(chart(), new Event("scrollend")),
    () => fireEvent.wheel(chart()),
  ]) {
    over()
    chart().scrollLeft = 5000
    fireEvent.click(screen.getByRole("button", { name: "Scroll forward" }))
    expect(chart().scrollLeft).toBe(5960)
  }
})

test("the bar an arrow leads to is pointed out, for a moment", async () => {
  const { user, chart } = setup()
  fireEvent.scroll(chart())
  const arrow = screen.getByRole("button", { name: "Scroll to Cart" })
  const row = arrow.closest(".dv-gantt-row") as HTMLElement
  await user.click(arrow)
  expect(row.hasAttribute("data-found")).toBe(true)
  fireEvent.animationEnd(row)
  expect(row.hasAttribute("data-found")).toBe(false)
})
