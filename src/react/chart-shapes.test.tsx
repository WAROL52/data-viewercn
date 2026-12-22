import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ECharts, getInstanceByDom } from "echarts/core"
import { beforeAll, expect, test, vi } from "vitest"
import { buildChartModel, TOTAL_KEY } from "../model/chart"
import { field } from "../model/fields"
import { createTranslator } from "../model/i18n"
import { type ChartConfig, type ChartFlag, type ChartType, resolveChart } from "../model/state"
import { createMemoryUrlAdapter } from "../model/url-adapter"
import { chartReady } from "../test/chart-ready"
import { ChartBlock, ChartView } from "./chart"
import { chartHeight, targetOf } from "./chart-option"
import { Harness } from "./harness"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  size: field.select([{ value: "s" }, { value: "l" }]),
  points: field.number({ label: "Points" }),
  due: field.date({ label: "Due" }),
}
const items = [
  { id: 1, status: "todo", team: "a", size: "s", points: 3, due: "2026-03-02" },
  { id: 2, status: "todo", team: "b", size: "l", points: 4, due: "2026-03-04" },
  { id: 3, status: "done", team: "a", size: "l", points: 5, due: "2027-01-05" },
  { id: 4, status: "done", team: "a", size: "l", points: 1, due: null },
]
const t = createTranslator()

beforeAll(chartReady, 90_000)

const config = (type: ChartType, flags: ChartFlag[] = [], extra: Partial<ChartConfig> = {}) =>
  resolveChart({ type, x: "status", flags, stats: [], ...extra }, fields)
const block = (chart: ChartConfig, onSelect = vi.fn()) => (
  <ChartBlock items={items} fields={fields} config={chart} t={t} locale="en" onSelect={onSelect} />
)
const drawn = (): ECharts =>
  getInstanceByDom(document.querySelector('[data-slot="chart-drawing"]') as HTMLElement) as ECharts
// biome-ignore lint/suspicious/noExplicitAny: the shape of the options depends on the type
const options = (): any => drawn().getOption()
const press = (data?: object): void => {
  const chart = drawn() as unknown as { trigger: (name: string, event: object) => void }
  chart.trigger("click", data ? { data } : {})
}

test("a sunburst has a ring for each level, and each ring filters its own field", () => {
  const onSelect = vi.fn()
  const levels = { group: "team", third: "size", sort: "desc" as const }
  const { rerender } = render(
    block(config("sunburst", ["values", "donut", "centerTotal", "dataTable"], levels), onSelect),
  )
  const series = options().series[0]
  expect(series.data[0].children[0].children[0].name).toBe("s")
  // Sorted before the drawing gets it, the largest first.
  expect(series.sort).toBeNull()
  expect(series.data.map((r: { value: number }) => r.value)).toEqual([2, 2])
  expect(series.radius[0]).toBe("25%")
  expect(series.label.formatter({ name: "a", value: 2 })).toBe("a 2")
  expect(options().title[0].text).toBe("4")
  expect(options().tooltip[0].formatter({ name: "<a>", value: 2 })).toBe("&lt;a&gt;: <b>2</b>")
  expect(screen.getAllByRole("columnheader")).toHaveLength(4)
  press({ key: "b", field: "team" })
  press({})
  press()
  expect(onSelect.mock.calls).toEqual([["b", "team"]])

  rerender(block(config("sunburst", [], { ...levels, sort: "asc" }), onSelect))
  expect(options().series[0].data[0].value).toBe(2)

  rerender(block(config("sunburst", ["drill", "rotate"]), onSelect))
  expect(options().series[0].nodeClick).toBe("rootToNode")
  expect(options().series[0].sort).toBeNull()
  expect(options().series[0].label.rotate).toBe("tangential")
  expect(options().series[0].label.formatter({ name: "a", value: 2 })).toBe("a")
  press({ key: "b", field: "team" })
  expect(onSelect).toHaveBeenCalledTimes(1)
})

test("a sankey goes from each level to the next", () => {
  const onSelect = vi.fn()
  const { rerender } = render(
    block(config("sankey", ["values", "gradient"], { third: "size" }), onSelect),
  )
  const series = options().series[0]
  // Without a grouping asked for, the flow goes to the next field there is.
  expect(series.data.map((n: { name: string }) => n.name)).toEqual([
    "0:todo",
    "0:done",
    "1:a",
    "1:b",
    "2:s",
    "2:l",
  ])
  expect(series.links).toContainEqual({ source: "1:a", target: "2:l", value: 2 })
  expect(series.label.formatter({ name: "0:todo", value: 2 })).toBe("To do 2")
  const tip = options().tooltip[0].formatter
  expect(tip({ dataType: "node", value: 2, data: { text: "To do" } })).toBe("To do: <b>2</b>")
  expect(tip({ dataType: "edge", value: 1, data: { source: "0:todo", target: "1:b" } })).toBe(
    "To do → b: <b>1</b>",
  )
  press({ key: "a", field: "team" })
  expect(onSelect).toHaveBeenCalledWith("a", "team")

  rerender(block(config("sankey", ["vertical", "alignLeft", "draggable"], { sort: "asc" })))
  expect(options().series[0]).toMatchObject({
    orient: "vertical",
    nodeAlign: "left",
    draggable: true,
  })
  expect(options().series[0].label.formatter({ name: "0:todo", value: 2 })).toBe("To do")
  expect(options().series[0].data[0].name).toBe("1:b")
  rerender(block(config("sankey", [], { sort: "desc" })))
  expect(options().series[0].data[0].name).toBe("1:a")
})

test("a calendar has a day for each date, a calendar for each year", async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const { rerender } = render(block(config("calendar", ["values", "monday"]), onSelect))
  const option = options()
  // The X-axis was no date: the calendar takes the first date field.
  expect(option.calendar.map((c: { range: string }) => c.range)).toEqual(["2026", "2027"])
  expect(option.calendar[0].dayLabel.firstDay).toBe(1)
  expect(option.series[1].data).toEqual([{ value: ["2027-01-05", 1], key: "2027-01-05" }])
  expect(option.series[0].label.formatter({ value: ["2026-03-02", 1] })).toBe("1")
  expect(option.tooltip[0].formatter({ value: ["2026-03-02", 1] })).toBe("2026-03-02: <b>1</b>")
  const action = vi.spyOn(drawn(), "dispatchAction")
  await user.tab()
  await user.keyboard("{End}")
  expect(action).toHaveBeenCalledWith({ type: "highlight", seriesIndex: 1, dataIndex: [0] })
  press({ key: "2027-01-05" })
  expect(onSelect).toHaveBeenCalledWith("2027-01-05", undefined)

  rerender(block(config("calendar", ["vertical"])))
  expect(options().calendar[0].orient).toBe("vertical")
  expect(options().calendar[0].dayLabel.firstDay).toBe(0)
})

test("a radar has an axis for each category and a polygon for each series", async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const flags: ChartFlag[] = ["values", "filled", "circle", "legend", "legendValues"]
  const { rerender } = render(block(config("radar", flags, { group: "team" }), onSelect))
  const option = options()
  expect(option.radar[0].shape).toBe("circle")
  expect(option.radar[0].indicator.map((i: { max: number }) => i.max)).toEqual([2, 2])
  expect(option.series[0].data[0].areaStyle.opacity).toBe(0.18)
  expect(option.series[0].label.formatter({ value: 2 })).toBe("2")
  expect(option.legend[0].formatter("a")).toBe("a 3")
  expect(option.tooltip[0].formatter({ name: "a", value: [1, 2] })).toBe(
    "<b>a</b><br>To do: 1<br>done: 2",
  )
  // The axis of the focused mark stands out.
  await user.tab()
  expect(options().radar[0].indicator[0].color).not.toBe(option.radar[0].indicator[0].color)
  await user.tab({ shift: true })

  const chart = drawn()
  const click = (dx: number, dy: number) =>
    chart.getZr().trigger("click", {
      offsetX: chart.getWidth() / 2 + dx,
      offsetY: chart.getHeight() * 0.47 + dy,
    } as never)
  click(0, -50)
  click(0, 50)
  click(1000, 0)
  expect(onSelect.mock.calls).toEqual([["todo"], ["done"]])

  rerender(block(config("radar", ["ownScale", "legend"], { group: "team" })))
  expect(options().radar[0].indicator.map((i: { max: number }) => i.max)).toEqual([1, 2])
  expect(options().series[0].data[0].areaStyle).toBeNull()
  rerender(block(config("radar", []), onSelect))
  expect(options().legend ?? []).toEqual([])
  expect(options().radar[0].shape).toBe("polygon")
  onSelect.mockClear()
  drawn()
    .getZr()
    .trigger("click", {
      offsetX: drawn().getWidth() / 2,
      offsetY: drawn().getHeight() / 2 - 50,
    } as never)
  expect(onSelect).toHaveBeenCalledWith("todo")
})

test("a gauge says how far the whole is from its target", () => {
  const onSelect = vi.fn()
  const { rerender } = render(block(config("gauge", ["values"]), onSelect))
  const dial = options().series[0]
  expect(dial.data).toEqual([{ name: "Count", value: 4, key: TOTAL_KEY }])
  expect(dial.max).toBe(5)
  expect(dial.detail.formatter(4)).toBe("4 / 5")
  expect(dial.pointer.show).toBe(false)
  rerender(
    block(config("gauge", ["zones", "needle"], { target: 50, y: { op: "avg", field: "points" } })),
  )
  expect(options().series[0].max).toBe(50)
  expect(options().series[0].data[0].value).toBe(3.25)
  expect(options().series[0].progress.show).toBe(false)
  rerender(block(config("gauge", ["byCategory"])))
  expect(options().series).toHaveLength(2)
  expect(options().series[1].data[0]).toMatchObject({ name: "done", value: 2 })
})

test("the graded colors and the zones follow the stylesheet's properties", () => {
  const root = document.documentElement.style
  root.setProperty("--chart-heat-low", "#010101")
  root.setProperty("--chart-bad", "#020202")
  try {
    const { rerender } = render(block(config("calendar")))
    expect(options().visualMap[0].inRange.color[0]).toBe("#010101")
    // The other end is the default one.
    expect(options().visualMap[0].inRange.color[1]).toBe("#104281")
    rerender(block(config("gauge", ["zones"])))
    expect(options().series[0].axisLine.lineStyle.color[0]).toEqual([1 / 3, "#020202"])
  } finally {
    root.removeProperty("--chart-heat-low")
    root.removeProperty("--chart-bad")
  }
})

test("a gauge of nothing ends at a hundred", () => {
  const zero = buildChartModel(
    items.map((i) => ({ ...i, points: 0 })),
    fields,
    config("gauge", [], { y: { op: "sum", field: "points" } }),
  )
  expect(zero.target).toBe(100)
})

test("each drawing knows where it keeps a mark, and how high it is", () => {
  const model = (type: ChartType, flags: ChartFlag[] = []) =>
    buildChartModel(items, fields, config(type, flags, { group: "team" }))
  expect(targetOf(model("radar"), 1)).toEqual({ seriesIndex: 0, dataIndex: [0, 1] })
  expect(targetOf(model("gauge", ["byCategory"]), 1)).toEqual({ seriesIndex: 1, dataIndex: [0] })
  expect(targetOf(model("sankey"), 1)).toEqual({ seriesIndex: 0, dataIndex: [1] })
  // Root, To do, a, b, done: every ring is a mark.
  expect(targetOf(model("sunburst"), 1)).toEqual({ seriesIndex: 0, dataIndex: [2] })
  expect(targetOf(model("sunburst"), 3)).toEqual({ seriesIndex: 0, dataIndex: [4] })
  expect(chartHeight(model("radar"))).toBe(380)
  expect(chartHeight(model("sunburst"))).toBe(420)
  expect(chartHeight(model("sankey"))).toBe(320)
  expect(chartHeight(model("sankey", ["vertical"]))).toBe(420)
  expect(chartHeight(model("gauge", ["byCategory"]), 300)).toBe(440)
  expect(chartHeight(model("calendar"))).toBe(364)
  expect(chartHeight(model("calendar", ["vertical"]))).toBe(1012)
})

test("a calendar without any date has nothing to chart", () => {
  render(
    <ChartBlock
      items={[{ id: 1, status: "todo" }]}
      fields={fields}
      config={config("calendar")}
      t={t}
      locale="en"
    />,
  )
  expect(screen.getByText("Nothing to chart.")).toBeTruthy()
})

test.each([
  ["chart=gauge", "Count of items"],
  ["chart=gauge&cflags=byCategory", "Count of items by status"],
  ["chart=sunburst&cgroup=team&cthird=size", "Count of items by status, grouped by team, size"],
])("%s is titled after what it shows", (query, title) => {
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter(`layout=chart&${query}`)}
    >
      <ChartView />
    </Harness>,
  )
  expect(screen.getByRole("heading").textContent).toBe(title)
})

test("pressing a ring slices by its field, and a gauge of everything by none", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter("layout=chart&chart=sunburst&cgroup=team&ctarget=20")
  const view = render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  press({ key: "b", field: "team" })
  await vi.waitFor(() => expect(adapter.read().get("slice")).toBe("team"))
  expect(adapter.read().get("sliceValue")).toBe("b")
  expect(adapter.read().get("ctarget")).toBe("20")
  view.unmount()

  const whole = createMemoryUrlAdapter("layout=chart&chart=gauge")
  render(
    <Harness fields={fields} items={items} adapter={whole}>
      <ChartView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "Count: 4" }))
  expect(whole.read().get("slice")).toBeNull()
})

test("a grouping left from another type doesn't cut a gauge into pieces", () => {
  const model = buildChartModel(items, fields, config("gauge", [], { group: "team" }))
  expect(model.series.map((s) => s.values)).toEqual([[4]])
})

test("a calendar keeps its axis when there is no date field to take", () => {
  expect(resolveChart({ type: "calendar" }, { status: fields.status }).x).toBe("status")
})

const openLevels = (query: string) => {
  const adapter = createMemoryUrlAdapter(`layout=chart&${query}`)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  const focused = () => document.activeElement?.getAttribute("aria-label")
  return { adapter, user, focused }
}

test("every ring of a sunburst is reached from the keyboard, and filters its field", async () => {
  const { adapter, user, focused } = openLevels("chart=sunburst&x=status&cgroup=team&cthird=size")
  screen.getByRole("button", { name: "To do: 2" }).focus()
  const action = vi.spyOn(drawn(), "dispatchAction")
  await user.keyboard("{ArrowDown}")
  expect(focused()).toBe("To do, a: 1")
  expect(action).toHaveBeenCalledWith({ type: "highlight", seriesIndex: 0, dataIndex: [2] })
  await user.keyboard("{ArrowRight}")
  expect(focused()).toBe("To do, b: 1")
  await user.keyboard("{ArrowDown}")
  expect(focused()).toBe("To do, b, l: 1")
  await user.keyboard("{ArrowUp}{Enter}")
  expect([adapter.read().get("slice"), adapter.read().get("sliceValue")]).toEqual(["team", "b"])
})

test("every node of a sankey is reached from the keyboard, level by level", async () => {
  const { adapter, user, focused } = openLevels("chart=sankey&x=status&cgroup=team&cthird=size")
  screen.getByRole("button", { name: "To do: 2" }).focus()
  await user.keyboard("{ArrowRight}")
  expect(focused()).toBe("team a: 3")
  await user.keyboard("{ArrowDown}")
  expect(focused()).toBe("team b: 1")
  await user.keyboard("{ArrowRight}")
  expect(focused()).toBe("size s: 1")
  await user.keyboard("{ArrowLeft}{Enter}")
  expect([adapter.read().get("slice"), adapter.read().get("sliceValue")]).toEqual(["team", "a"])
})

test("an upright sankey changes level with Up and Down", async () => {
  const { user, focused } = openLevels("chart=sankey&x=status&cgroup=team&cflags=vertical")
  screen.getByRole("button", { name: "To do: 2" }).focus()
  await user.keyboard("{ArrowDown}")
  expect(focused()).toBe("team a: 3")
  await user.keyboard("{ArrowRight}")
  expect(focused()).toBe("team b: 1")
})
