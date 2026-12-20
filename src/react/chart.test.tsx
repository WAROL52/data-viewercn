import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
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
    expect(container.querySelector(".dv-legend")).toBeTruthy()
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
  expect(container.querySelector("svg")).toBeTruthy()
  expect(container.querySelector(".dv-legend")).toBeNull()
})

test("a pie of one slice is a full circle, and slices past the limit merge into Other", () => {
  const one = render(
    <ChartBlock
      items={[{ id: 1, status: "todo" }]}
      fields={fields}
      config={config("pie")}
      t={t}
      locale="en"
    />,
  )
  expect(one.container.querySelector("path")?.getAttribute("d")).toContain("A 120 120 0 1 1")
  one.unmount()
  const merged = render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config("pie", { x: "points", maxSlices: 2 })}
      t={t}
      locale="en"
    />,
  )
  expect(screen.getByRole("button", { name: /Other/ })).toBeTruthy()
  merged.unmount()
})

test("labels that would not fit are cut, and standing ones thinned out", () => {
  const long = Array.from({ length: 30 }, (_, i) => `Team number ${i} of the whole company`)
  const many = long.map((team, id) => ({ id, team }))
  const def = { team: field.select(long.map((value) => ({ value }))) }
  const drawn = (type: ChartType) =>
    render(
      <ChartBlock
        items={many}
        fields={def}
        config={resolveChart({ type, x: "team" }, def)}
        t={t}
        locale="en"
      />,
    ).container
  const labels = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-slot="chart-mark"] > text')]
      .map((el) => el.textContent ?? "")
      .filter((text) => text.startsWith("T"))
  const columns = labels(drawn("column"))
  expect(columns.length).toBeLessThan(30)
  expect(columns[0]?.endsWith("…")).toBe(true)
  const bars = labels(drawn("bar"))
  expect(bars).toHaveLength(30)
  expect(bars[0]?.endsWith("…")).toBe(true)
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

test("a chart of zeros draws without dividing by zero, and a legend can hide its values", () => {
  const zeros = items.map((i) => ({ ...i, points: 0 }))
  const pie = render(
    <ChartBlock
      items={zeros}
      fields={fields}
      config={config("pie", { y: { op: "sum", field: "points" }, flags: ["legend"], stats: [] })}
      t={t}
      locale="en"
    />,
  )
  expect(pie.container.querySelector(".dv-legend b")).toBeNull()
  pie.unmount()
  const bars = render(
    <ChartBlock
      items={zeros}
      fields={fields}
      config={config("column", { y: { op: "sum", field: "points" } })}
      t={t}
      locale="en"
    />,
  )
  expect(bars.container.querySelector("svg")).toBeTruthy()
})

test("ChartBlock without a select handler still lets a mark be pressed", async () => {
  const user = userEvent.setup()
  render(<ChartBlock items={items} fields={fields} config={config("column")} t={t} locale="en" />)
  await user.click(screen.getAllByRole("button")[0] as HTMLElement)
  expect(screen.getAllByRole("button").length).toBeGreaterThan(0)
})
