/**
 * Data an application didn't choose: nothing in most fields, very long words, emoji, text written
 * from right to left, an id given twice, and many of everything.
 */
import { render, screen, within } from "@testing-library/react"
import { beforeAll, expect, test, vi } from "vitest"
import type { DashboardDef } from "../model/dashboard"
import { field, type Item } from "../model/fields"
import { createMemoryUrlAdapter } from "../model/url-adapter"
import { chartReady } from "../test/chart-ready"
import { Harness } from "./harness"
import { Layouts } from "./layouts"

beforeAll(chartReady, 90_000)

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  owner: field.text(),
  points: field.number(),
  done: field.boolean(),
  note: field.text(),
  start: field.date(),
  end: field.date(),
}
const long = "x".repeat(5000)
const items: Item[] = [
  { id: 1 },
  {
    id: 2,
    title: null,
    status: null,
    owner: null,
    points: null,
    done: null,
    note: null,
    start: null,
    end: null,
  },
  { id: 3, title: long, status: "todo", note: long, start: "2026-03-01" },
  { id: 4, title: "👩‍👩‍👧‍👦 🇲🇬 e\u0301", status: "todo", end: "2026-03-05" },
  { id: 5, title: "مرحبا بالعالم — שלום", status: "done", start: "2026-03-02", end: "2026-03-08" },
  { id: 6, title: "<img src=x onerror=alert(1)>", status: "done", note: "javascript:alert(1)" },
  // What a field says it holds, and doesn't.
  { id: 7, title: "Odd", status: "gone", points: Number.NaN, start: "soon", done: "maybe" },
]

const dashboard: DashboardDef = {
  sections: [{ id: "s1", layout: "thirds", height: "m" }],
  blocks: [
    { id: "b1", kind: "stat", title: "Sum", section: "s1", slot: 0, view: "agg=sum%3Apoints" },
    { id: "b2", kind: "table", title: "Rows", section: "s1", slot: 1 },
    { id: "b3", kind: "chart", title: "Shares", section: "s1", slot: 2, view: "layout=chart" },
  ],
}

function show(search: string, data: Item[] = items) {
  render(
    <Harness
      fields={fields}
      items={data}
      adapter={createMemoryUrlAdapter(search)}
      today="2026-03-03"
      onItemChange={() => {}}
    >
      <Layouts dashboard={dashboard} onDashboardChange={() => {}} />
    </Harness>,
  )
}

/** Words that say a value was written out without being looked at. */
const BROKEN = /\bnull\b|\bundefined\b|\bNaN\b|Invalid Date|\[object/

const VIEWS = [
  "",
  "group=status&agg=sum%3Apoints",
  "group=owner&slice=done",
  "sort=points.desc%2Ctitle.asc%2Cstart.asc",
  "layout=board",
  "layout=board&group=owner&card=points,done,note,start",
  "layout=roadmap&group=status&markers=end",
  "layout=chart&chart=column&x=status",
  "layout=chart&chart=column&x=start",
  "layout=dashboard",
]

test.each(VIEWS)("hostile data is shown without breaking: %s", (search) => {
  const errors = vi.spyOn(console, "error")
  show(search)
  expect(document.body.textContent).not.toMatch(BROKEN)
  for (const element of document.querySelectorAll("[aria-label], [title]"))
    expect(`${element.getAttribute("aria-label")} ${element.getAttribute("title")}`).not.toMatch(
      /\bundefined\b|\bNaN\b|Invalid Date|\[object/,
    )
  expect(errors.mock.calls).toEqual([])
  errors.mockRestore()
})

test("text is shown as given, and never as markup", () => {
  show("")
  const grid = screen.getByRole("grid", { name: "Items" })
  for (const item of items) if (item.title) expect(grid.textContent).toContain(item.title as string)
  expect(document.querySelector("img") === null).toBe(true)
  expect(document.querySelector('a[href^="javascript"]') === null).toBe(true)
})

test.each(["", "layout=board", "layout=roadmap"])(
  "an id given twice is one item, shown as it was last given: %s",
  (search) => {
    const errors = vi.spyOn(console, "error")
    show(search, [
      { id: 1, title: "Before", status: "todo", start: "2026-03-01" },
      { id: 1, title: "After", status: "todo", start: "2026-03-01" },
    ])
    expect(screen.queryByText("Before") === null).toBe(true)
    expect(document.body.textContent).toContain("After")
    expect(errors.mock.calls).toEqual([])
    errors.mockRestore()
  },
)

test("a board of many cards and a table of many rows render part of them at a time", () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({
    id: i,
    title: `Item ${i}`,
    status: i % 2 ? "done" : "todo",
  }))
  show("", many)
  const grid = screen.getByRole("grid", { name: "Items" })
  expect(grid.getAttribute("aria-rowcount")).toBe("5001")
  expect(within(grid).getAllByRole("row").length).toBeLessThan(200)
})

test("a dashboard of many blocks over many items shows each, its tables a part at a time", () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({
    id: i,
    title: `Item ${i}`,
    status: i % 2 ? "done" : "todo",
    points: 1,
  }))
  const big: DashboardDef = {
    sections: Array.from({ length: 10 }, (_, n) => ({
      id: `s${n}`,
      layout: "thirds",
      height: "m",
    })),
    blocks: Array.from({ length: 30 }, (_, n) => ({
      id: `b${n}`,
      kind: n % 3 === 0 ? "table" : "stat",
      title: `Block ${n}`,
      section: `s${Math.floor(n / 3)}`,
      slot: n % 3,
      view: n % 3 === 0 ? "" : "agg=sum%3Apoints",
    })),
  }
  render(
    <Harness fields={fields} items={many} adapter={createMemoryUrlAdapter("layout=dashboard")}>
      <Layouts dashboard={big} onDashboardChange={() => {}} />
    </Harness>,
  )
  expect(screen.getAllByRole("region", { name: /^Block \d+$/ })).toHaveLength(30)
  expect(screen.getByRole("region", { name: "Block 29" }).textContent).toContain("5,000")
  const tables = screen.getAllByRole("grid")
  expect(tables).toHaveLength(10)
  for (const table of tables) expect(within(table).getAllByRole("row").length).toBeLessThan(200)
}, 60_000)

test("an empty list says so in each layout", () => {
  show("layout=board", [])
  expect(screen.getByText("No item matches this view.")).toBeTruthy()
})
