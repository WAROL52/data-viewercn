import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ECharts, getInstanceByDom } from "echarts/core"
import { renderToString } from "react-dom/server"
import { expect, test, vi } from "vitest"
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
import { ChartBlock, ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, status: "todo", team: "a", points: 3 },
  { id: 2, status: "todo", team: "b", points: 4 },
  { id: 3, status: "done", team: "a", points: 5 },
  { id: 4, status: null, team: "b", points: 1 },
]
const t = createTranslator()

const config = (type: ChartType, extra: Partial<ChartConfig> = {}): ChartConfig =>
  resolveChart(
    { type, x: "status", flags: [...CHART_FLAGS], stats: [...CHART_STATS], ...extra },
    fields,
  )

test.each(CHART_TYPES)(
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

test("the server writes the drawing, with the texts of the data escaped", () => {
  const html = renderToString(
    <ChartBlock
      items={[{ id: 1, status: "<img src=x>" }]}
      fields={fields}
      config={config("column")}
      t={t}
      locale="en"
    />,
  )
  expect(html).toContain("<svg")
  expect(html).toContain("&lt;img")
  expect(html).not.toContain("<img")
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
  expect(action).toHaveBeenCalledWith({ type: "highlight", dataIndex: 0 })
  await user.keyboard("{ArrowRight}")
  expect(action).toHaveBeenCalledWith({ type: "downplay", dataIndex: 0 })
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
  chart.trigger("click", { dataIndex: 1 })
  expect(onSelect).toHaveBeenCalledWith("done")
  unmount()
})

test("ChartBlock without a select handler still lets a mark be pressed", async () => {
  const user = userEvent.setup()
  render(<ChartBlock items={items} fields={fields} config={config("column")} t={t} locale="en" />)
  await user.click(screen.getAllByRole("button")[0] as HTMLElement)
  expect(screen.getAllByRole("button").length).toBeGreaterThan(0)
})
