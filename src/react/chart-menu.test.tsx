import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, expect, test, vi } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, status: "todo", team: "a", points: 3 },
  { id: 2, status: "done", team: "b", points: 5 },
]

beforeAll(chartReady, 90_000)

function open(query = "layout=chart", shown: Parameters<typeof Harness>[0]["fields"] = fields) {
  const adapter = createMemoryUrlAdapter(query)
  const user = userEvent.setup()
  render(
    <Harness fields={shown} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  const menu = () => user.click(screen.getByRole("button", { name: "Configure" }))
  // A row reads "Layout: Column": what it sets, then what is chosen.
  const named = (label: string) => new RegExp(`^${label}:`)
  const labels: Record<string, string> = {
    layout: "Layout",
    x: "X-axis",
    group: "Group by \\(optional\\)",
    y: "Y-axis",
    field: "Field",
    order: "Sort by value",
    slices: "Max slices",
    third: "Then by",
    variant: "Variant",
    target: "Target",
    display: "Display",
    style: "Style",
    statistics: "Statistics",
  }
  const row = (name: string) =>
    screen.queryByRole("menuitem", { name: named(labels[name] as string) })
  const enter = async (name: string) =>
    user.click(await screen.findByRole("menuitem", { name: named(labels[name] as string) }))
  const pick = async (name: string, option: string) => {
    await menu()
    await enter(name)
    await user.click(await screen.findByRole("menuitemradio", { name: option }))
    await user.keyboard("{Escape}{Escape}")
  }
  const tick = async (name: string, option: string) => {
    await menu()
    await enter(name)
    await user.click(await screen.findByRole("menuitemcheckbox", { name: option }))
    await user.keyboard("{Escape}{Escape}")
  }
  return { adapter, user, menu, row, pick, tick }
}

test("the chart says what it draws", () => {
  open("layout=chart&x=status&cgroup=team&y=sum:points")
  expect(screen.getByRole("heading").textContent).toBe("Sum of Points by status, grouped by team")
})

test("Configure opens a menu that sets the layout, the axes and the grouping", async () => {
  const { adapter, row, pick } = open()
  expect(screen.getByRole("heading").textContent).toBe("Count of items by status")
  expect(row("layout") === null).toBe(true)
  await pick("layout", "Stacked bar")
  await pick("x", "team")
  await pick("group", "status")
  expect(adapter.read().get("chart")).toBe("stacked-bar")
  expect(adapter.read().get("x")).toBe("team")
  expect(adapter.read().get("cgroup")).toBe("status")
  await pick("group", "None")
  expect(adapter.read().get("cgroup")).toBeNull()
  await pick("order", "Descending")
  expect(adapter.read().get("csort")).toBe("desc")
})

test("the Y-axis counts items, or aggregates a number field", async () => {
  const { adapter, menu, row, pick } = open()
  await menu()
  expect(row("field") === null).toBe(true)
  await userEvent.keyboard("{Escape}")
  await pick("y", "Sum")
  expect(adapter.read().get("y")).toBe("sum:points")
  await pick("y", "Average")
  expect(adapter.read().get("y")).toBe("avg:points")
  await pick("field", "Points")
  await pick("y", "Count")
  expect(adapter.read().get("y")).toBe("count")
})

test("the aggregated field is chosen among the number fields", async () => {
  const { adapter, pick } = open("layout=chart&y=sum:points", {
    ...fields,
    hours: field.number({ label: "Hours" }),
  })
  await pick("field", "Hours")
  expect(adapter.read().get("y")).toBe("sum:hours")
})

test("only the options of the layout are offered", { timeout: 30_000 }, async () => {
  const { adapter, menu, row, pick, tick } = open()
  await tick("style", "Pill")
  expect(adapter.read().get("cflags")).toContain("pill")
  await tick("style", "Pill")
  await tick("display", "Show data table")
  await tick("display", "Show values")
  await tick("statistics", "Median")
  expect(adapter.read().get("cflags")).toBe("dataTable")
  expect(adapter.read().get("cstats")).toBe("median")
  await tick("statistics", "Median")
  expect(adapter.read().get("cstats")).toBeNull()
  await pick("layout", "Pie")
  await menu()
  expect(row("group") === null).toBe(true)
  expect(row("order") === null).toBe(true)
  await userEvent.keyboard("{Escape}")
  await pick("slices", "4")
  expect(adapter.read().get("cmax")).toBe("4")
  await pick("slices", "All")
  expect(adapter.read().get("cmax")).toBeNull()
})

test("without a number field, only counting is offered", async () => {
  const { menu, row } = open("layout=chart", { status: fields.status })
  await menu()
  expect(row("layout") === null).toBe(false)
  expect(row("y") === null).toBe(true)
})

test("one series is named after what it measures", () => {
  open("layout=chart&x=status&cflags=dataTable")
  expect(screen.getByRole("columnheader", { name: "Count" })).toBeTruthy()
})

test("the drawing can be downloaded", async () => {
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  const { menu, user } = open()
  await menu()
  await user.click(await screen.findByRole("menuitem", { name: "Download SVG" }))
  expect(clicked).toHaveBeenCalledOnce()
  clicked.mockRestore()
})

test("with nothing drawn, there is nothing to download", async () => {
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  const { menu, user } = open("layout=chart&q=nothing-like-this")
  await menu()
  await user.click(await screen.findByRole("menuitem", { name: "Download PNG" }))
  expect(clicked).not.toHaveBeenCalled()
  clicked.mockRestore()
})

test("a flow has no empty grouping, and takes a third level", async () => {
  const { adapter, menu, pick } = open("layout=chart&chart=sankey")
  await menu()
  await userEvent.click(await screen.findByRole("menuitem", { name: /^Group by/ }))
  expect(screen.queryByRole("menuitemradio", { name: "None" })).toBeNull()
  await userEvent.keyboard("{Escape}{Escape}")
  await pick("group", "team")
  await pick("third", "Points")
  expect(adapter.read().get("cthird")).toBe("points")
  await pick("third", "None")
  expect(adapter.read().get("cthird")).toBeNull()
})

test("a gauge takes a target, and an axis only by category", { timeout: 30_000 }, async () => {
  const { adapter, menu, row, pick, tick } = open("layout=chart&chart=gauge")
  await menu()
  expect(row("x") === null).toBe(true)
  await userEvent.keyboard("{Escape}")
  await pick("target", "50")
  expect(adapter.read().get("ctarget")).toBe("50")
  await pick("target", "Auto")
  expect(adapter.read().get("ctarget")).toBeNull()
  await tick("display", "One per category")
  await menu()
  expect(row("x") === null).toBe(false)
})

test("a calendar is offered when there are dates, and takes only them", async () => {
  const { menu } = open("layout=chart")
  await menu()
  await userEvent.click(await screen.findByRole("menuitem", { name: /^Layout/ }))
  expect(screen.queryByRole("menuitemradio", { name: "Calendar" })).toBeNull()
})

test("along a calendar go the date fields", async () => {
  const { menu } = open("layout=chart&chart=calendar", {
    ...fields,
    due: field.date({ label: "Due" }),
  })
  await menu()
  await userEvent.click(await screen.findByRole("menuitem", { name: /^X-axis/ }))
  expect(screen.getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual(["Due"])
})

test("each layout offers its own looks", async () => {
  const { adapter, pick } = open("layout=chart&chart=pie")
  await pick("variant", "Rose")
  expect(adapter.read().get("cvar")).toBe("rose")
  await pick("variant", "Standard")
  expect(adapter.read().get("cvar")).toBeNull()
})
