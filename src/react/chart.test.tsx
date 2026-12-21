import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ECharts, getInstanceByDom } from "echarts/core"
import { beforeAll, expect, test, vi } from "vitest"
import { field } from "../model/fields.ts"
import { createTranslator } from "../model/i18n.ts"
import {
  CHART_FLAGS,
  CHART_STATS,
  CHART_TYPES,
  type ChartConfig,
  type ChartType,
  resolveChart,
} from "../model/state.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartBlock, ChartOptionsContext, ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
  due: field.date(),
}
const items = [
  { id: 1, status: "todo", team: "a", points: 3, due: "2026-03-02" },
  { id: 2, status: "todo", team: "b", points: 4, due: "2026-03-04" },
  { id: 3, status: "done", team: "a", points: 5, due: "2027-01-05" },
  { id: 4, status: null, team: "b", points: 1, due: null },
]
const t = createTranslator()

beforeAll(chartReady, 90_000)

const config = (type: ChartType, extra: Partial<ChartConfig> = {}): ChartConfig =>
  resolveChart(
    { type, x: "status", flags: [...CHART_FLAGS], stats: [...CHART_STATS], ...extra },
    fields,
  )

// A burn-up shares nothing out: it has no statistics.
test.each(CHART_TYPES.filter((type) => type !== "burnup"))(
  "a %s chart draws every mark with a description, a legend, stats and a data table",
  (type) => {
    const { container } = render(
      <ChartBlock
        items={items}
        fields={fields}
        config={config(type, { group: "team" })}
        t={t}
        locale="en"
      />,
    )
    expect(container.querySelector("svg")).toBeTruthy()
    expect(screen.getAllByRole("button").length).toBeGreaterThan(1)
    expect(container.textContent).toContain("Items")
    expect(container.querySelector(".dv-stats")).toBeTruthy()
    expect(container.querySelector("table.dv-data")).toBeTruthy()
  },
)

test.each(CHART_TYPES)("a %s chart without extras still draws", (type) => {
  const { container } = render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config(type, { flags: [], stats: [] })}
      t={t}
      locale="en"
    />,
  )
  expect(container.querySelector('[data-slot="chart-drawing"] svg')).toBeTruthy()
  expect(container.querySelector("table")).toBeNull()
})

test("slices past the limit merge into Other", () => {
  render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config("pie", { x: "points", maxSlices: 2 })}
      t={t}
      locale="en"
    />,
  )
  expect(screen.getByRole("button", { name: /Other/ })).toBeTruthy()
})

test("no item means nothing to chart", () => {
  render(<ChartBlock items={[]} fields={fields} config={config("bar")} t={t} locale="en" />)
  expect(screen.getByText("Nothing to chart.")).toBeTruthy()
})

test("a mark named by its category and values, pressed, slices the view by it", async () => {
  const adapter = createMemoryUrlAdapter("layout=chart&chart=column&x=status")
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: /^To do: / }))
  expect(adapter.read().get("slice")).toBe("status")
  expect(adapter.read().get("sliceValue")).toBe("todo")
})

test("pressing the Other mark clears the slice", async () => {
  const adapter = createMemoryUrlAdapter("layout=chart&chart=pie&x=points&cmax=2")
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: /^Other/ }))
  expect(adapter.read().get("slice")).toBeNull()
})

test("a chart of zeros still draws", () => {
  const zeros = items.map((i) => ({ ...i, points: 0 }))
  for (const type of ["pie", "column"] as const) {
    const { container, unmount } = render(
      <ChartBlock
        items={zeros}
        fields={fields}
        config={config(type, { y: { op: "sum", field: "points" } })}
        t={t}
        locale="en"
      />,
    )
    expect(container.querySelector("svg")).toBeTruthy()
    unmount()
  }
})

/** The ECharts instance of the drawing on screen. */
const drawn = (): ECharts =>
  getInstanceByDom(document.querySelector('[data-slot="chart-drawing"]') as HTMLElement) as ECharts

test("a mark that takes the focus is shown in the drawing, until it leaves", async () => {
  const user = userEvent.setup()
  render(<ChartBlock items={items} fields={fields} config={config("column")} t={t} locale="en" />)
  const action = vi.spyOn(drawn(), "dispatchAction")
  await user.tab()
  expect(action).toHaveBeenCalledWith({ type: "showTip", seriesIndex: 0, dataIndex: 0 })
  expect(action).toHaveBeenCalledWith({ type: "highlight", seriesIndex: 0, dataIndex: [0] })
  await user.keyboard("{ArrowRight}")
  expect(action).toHaveBeenCalledWith({ type: "downplay", seriesIndex: 0, dataIndex: [0] })
  expect(action).toHaveBeenCalledWith({ type: "showTip", seriesIndex: 0, dataIndex: 1 })
})

test("redrawing lets go of what was pointed at", () => {
  const block = (locale: string) => (
    <ChartBlock items={items} fields={fields} config={config("pie")} t={t} locale={locale} />
  )
  const { rerender } = render(block("en"))
  const action = vi.spyOn(drawn(), "dispatchAction")
  rerender(block("fr"))
  expect(action).toHaveBeenCalledWith({ type: "downplay" })
})

test.each([
  ["column", "xAxisIndex"],
  ["bar", "yAxisIndex"],
] as const)("in a %s chart, pressing anywhere in a category's band selects it", (type, axis) => {
  const onSelect = vi.fn()
  render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config(type)}
      t={t}
      locale="en"
      onSelect={onSelect}
    />,
  )
  const chart = drawn()
  const middle = chart.convertToPixel({ [axis]: 0 }, 1) as number
  const at =
    axis === "xAxisIndex"
      ? { offsetX: middle, offsetY: 100 }
      : { offsetX: chart.getWidth() / 2, offsetY: middle }
  chart.getZr().trigger("click", at as never)
  expect(onSelect).toHaveBeenLastCalledWith("done")
  onSelect.mockClear()
  chart.getZr().trigger("click", { offsetX: 1, offsetY: 1 } as never)
  expect(onSelect).not.toHaveBeenCalled()
})

test("in a pie, pressing a slice selects its category", () => {
  const onSelect = vi.fn()
  const { unmount } = render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config("pie")}
      t={t}
      locale="en"
      onSelect={onSelect}
    />,
  )
  const chart = drawn() as unknown as { trigger: (name: string, event: object) => void }
  chart.trigger("click", { data: { key: "done" } })
  expect(onSelect).toHaveBeenCalledWith("done", undefined)
  unmount()
})

test("ChartBlock without a select handler still lets a mark be pressed", async () => {
  const user = userEvent.setup()
  render(<ChartBlock items={items} fields={fields} config={config("column")} t={t} locale="en" />)
  await user.click(screen.getAllByRole("button")[0] as HTMLElement)
  expect(screen.getAllByRole("button").length).toBeGreaterThan(0)
})

/** The options ECharts holds for the chart on screen. */
// biome-ignore lint/suspicious/noExplicitAny: the shape of the options depends on the type
const options = (): any => drawn().getOption()
const block = (type: ChartType, flags: ChartConfig["flags"], extra: Partial<ChartConfig> = {}) => (
  <ChartBlock
    items={items}
    fields={fields}
    config={config(type, { flags, stats: [], ...extra })}
    t={t}
    locale="en"
  />
)

test("an average line measures the values, or the stacks", () => {
  const { rerender } = render(block("column", ["average"]))
  // todo 2, done 1, no value 1.
  expect(options().series[0].markLine.data).toMatchObject([{ yAxis: 4 / 3 }])
  expect(options().series[0].markLine.label.formatter()).toBe("1.33")
  rerender(block("stacked-bar", ["average"], { group: "team" }))
  expect(options().series[0].markLine.data).toMatchObject([{ xAxis: 4 / 3 }])
  expect(options().series[1].markLine.data).toEqual([])
  rerender(block("stacked-bar", ["average", "percent"], { group: "team" }))
  expect(options().series[0].markLine.data).toEqual([])
})

test("zoom adds a slider along the categories", () => {
  const { rerender } = render(block("column", ["zoom", "legend"], { group: "team" }))
  expect(options().dataZoom[0].xAxisIndex).toBe(0)
  rerender(block("column", ["zoom"]))
  expect(options().dataZoom[0].xAxisIndex).toBe(0)
  rerender(block("bar", ["zoom"]))
  expect(options().dataZoom[0].yAxisIndex).toBe(0)
  rerender(block("bar", []))
  expect(options().dataZoom ?? []).toEqual([])
})

test("areas can be stacked", () => {
  const { rerender } = render(block("area", ["stack"], { group: "team" }))
  expect(options().series.map((s: { stack: string }) => s.stack)).toEqual(["all", "all"])
  rerender(block("area", [], { group: "team" }))
  expect(options().series[0].stack).toBeNull()
  expect(options().series[0].areaStyle.opacity).toBe(0.18)
})

test("a donut can say the total in its hole", () => {
  const { rerender } = render(block("pie", ["donut", "centerTotal"]))
  expect(options().title[0].text).toBe("4")
  rerender(block("pie", ["donut", "centerTotal", "legend"]))
  expect(options().title[0].top).toBe("46%")
  rerender(block("pie", ["centerTotal"]))
  expect(options().title ?? []).toEqual([])
})

test("a heatmap has one cell for each series of a category", async () => {
  const user = userEvent.setup()
  render(block("heatmap", ["values"], { group: "team" }))
  const cells = options().series[0]
  expect(cells.data).toHaveLength(6)
  expect(cells.label.formatter({ value: cells.data[0].value })).toBe("1")
  expect(options().tooltip[0].formatter({ value: [0, 1, 1] })).toBe("To do · b: <b>1</b>")
  const action = vi.spyOn(drawn(), "dispatchAction")
  await user.tab()
  expect(action).toHaveBeenCalledWith({ type: "highlight", seriesIndex: 0, dataIndex: [0, 1] })
})

test("a treemap has one tile for each category, holding its series", async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const tiles = (flags: ChartConfig["flags"], group: string) => (
    <ChartBlock
      items={items}
      fields={fields}
      config={config("treemap", { flags, stats: [], group })}
      t={t}
      locale="en"
      onSelect={onSelect}
    />
  )
  const { rerender } = render(tiles(["values"], "team"))
  const series = options().series[0]
  expect(series.data[0].children).toHaveLength(2)
  expect(series.label.formatter({ name: "a", value: 2 })).toBe("a\n2")
  expect(options().tooltip[0].formatter({ name: "<a>", value: 2 })).toBe("&lt;a&gt;: <b>2</b>")
  const action = vi.spyOn(drawn(), "dispatchAction")
  await user.tab()
  await user.keyboard("{ArrowRight}")
  expect(action).toHaveBeenCalledWith({ type: "highlight", seriesIndex: 0, dataIndex: [4] })
  const chart = drawn() as unknown as { trigger: (name: string, event: object) => void }
  chart.trigger("click", { data: { key: "done" } })
  chart.trigger("click", { data: {} })
  expect(onSelect.mock.calls).toEqual([["done", undefined]])
  rerender(tiles([], ""))
  expect(options().series[0].data[0].children).toBeUndefined()
  expect(options().series[0].label.formatter({ name: "a", value: 2 })).toBe("a")
  const flat = vi.spyOn(drawn(), "dispatchAction")
  await user.tab({ shift: true })
  await user.tab()
  expect(flat).toHaveBeenCalledWith({
    type: "highlight",
    seriesIndex: 0,
    dataIndex: [expect.any(Number)],
  })
})

test("the developer has the last word on the options", () => {
  render(
    <ChartOptionsContext
      value={(option, model) => ({ ...option, title: { text: model.config.type } })}
    >
      {block("column", [])}
    </ChartOptionsContext>,
  )
  expect(options().title[0].text).toBe("column")
})

// ECharts warns of anything asked of a drawing it has let go.
test.each([config("pie"), config("column", { variant: "polar" })])(
  "a $type chart leaves without a warning",
  (of) => {
    const warn = vi.spyOn(console, "warn")
    const chart = (shown: ChartConfig) => (
      <ChartBlock items={items} fields={fields} config={shown} t={t} locale="en" />
    )
    const { rerender, unmount } = render(chart(of))
    // Its clicks are taken off, then on again, while it stays.
    rerender(chart({ ...of }))
    unmount()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  },
)
