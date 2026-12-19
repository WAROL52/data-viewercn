import assert from "node:assert/strict"
import { test } from "node:test"
import { buildChartModel } from "./chart.ts"
import { createTranslator } from "./i18n.ts"
import {
  ChartBlock,
  ChartConfigFields,
  ChartGraphic,
  ChartView,
  chartFromForm,
  FLAGS_BY_TYPE,
} from "./react-chart.ts"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import { check, fields, items, q, qa, render, setValue } from "./react-harness.test.ts"
import { CHART_TYPES, type ChartConfig, defaultState, type ViewState } from "./state.ts"

const t = createTranslator()
const config = (extra: Partial<ChartConfig> = {}): ChartConfig => ({
  type: "column",
  x: "status",
  y: { op: "count" },
  flags: [],
  stats: [],
  sort: "none",
  ...extra,
})
const block = (c: ChartConfig, data = items) =>
  render(h(ChartBlock, { items: data, fields, config: c, t, locale: "en" }))

test("every chart type renders an svg with its marks", () => {
  for (const type of CHART_TYPES) {
    const { container } = block(
      config({
        type,
        group: "team",
        flags: ["values", "points", "percentLabels", "donut", "percent"],
        y: { op: "sum", field: "points" },
      }),
    )
    assert.ok(container.querySelector("svg[role=img]") !== null, type)
    assert.equal(q(container, "svg").getAttribute("aria-label"), t(`chart.type.${type}`))
  }
  assert.equal(qa(block(config()).container, "rect").length, 4)
  assert.equal(qa(block(config({ type: "pie" })).container, "path").length, 4)
  assert.equal(qa(block(config({ type: "area" })).container, "polygon").length, 1)
  assert.equal(qa(block(config({ type: "line", flags: ["points"] })).container, "circle").length, 4)
  assert.ok(
    block(
      config({ type: "stacked-bar", group: "team", flags: ["values"] }),
    ).container.querySelector("text") !== null,
  )
})

test("graphics handle lone slices, empty slices and empty series", () => {
  const one = block(config({ type: "pie" }), [{ id: 1, status: "todo" }])
  assert.ok(q(one.container, "path").getAttribute("d")?.includes("Z"))
  const zero = block(
    config({ type: "pie", flags: ["percentLabels"], y: { op: "sum", field: "points" } }),
    [
      { id: 1, status: "todo", points: 0 },
      { id: 2, status: "done", points: 0 },
    ],
  )
  assert.equal(qa(zero.container, "text").length, 0)
  const model = buildChartModel([], fields, config({ type: "pie" }))
  const pie = render(h(ChartGraphic, { model, t, locale: "en" }))
  assert.equal(qa(pie.container, "path").length, 0)
  const line = render(
    h(ChartGraphic, {
      model: buildChartModel([], fields, config({ type: "area" })),
      t,
      locale: "en",
    }),
  )
  assert.equal(qa(line.container, "polygon").length, 0)
  const bars = render(
    h(ChartGraphic, { model: buildChartModel([], fields, config()), t, locale: "en" }),
  )
  assert.equal(qa(bars.container, "rect").length, 0)
})

test("legend, stats and data table follow the flags", () => {
  const full = block(
    config({
      group: "team",
      flags: ["legend", "legendValues", "dataTable"],
      stats: ["total", "topShare"],
    }),
  )
  assert.equal(qa(full.container, ".dv-legend li").length, 3)
  assert.match(q(full.container, ".dv-legend li").textContent ?? "", /a/)
  assert.equal(qa(full.container, ".dv-stat").length, 2)
  assert.match(qa(full.container, ".dv-stat dd")[1]?.textContent ?? "", /%$/)
  assert.equal(qa(full.container, ".dv-data tbody tr").length, 4)
  const merged = block(config({ type: "pie", maxSlices: 1, flags: ["legend"] }))
  assert.match(qa(merged.container, ".dv-legend li").at(-1)?.textContent ?? "", /Other/)
  const bare = block(config())
  assert.ok(
    bare.container.querySelector(".dv-legend") === null &&
      bare.container.querySelector(".dv-stats") === null &&
      bare.container.querySelector(".dv-data") === null,
  )
  assert.match(q(block(config(), []).container, ".dv-empty").textContent ?? "", /Nothing to chart/)
})

test("the config panel offers the options of the chosen type", () => {
  assert.ok(FLAGS_BY_TYPE.pie.includes("donut") && !FLAGS_BY_TYPE.column.includes("donut"))
  const pie = render(
    h(ChartConfigFields, {
      config: config({
        type: "pie",
        flags: ["donut"],
        group: "team",
        stats: ["max"],
        y: { op: "sum", field: "points" },
      }),
      fields,
      t,
    }),
  )
  assert.ok(pie.container.querySelector('input[name="cmax"]') !== null)
  assert.ok(pie.container.querySelector('select[name="csort"]') === null)
  assert.equal((q(pie.container, 'input[value="donut"]') as HTMLInputElement).checked, true)
  assert.equal((q(pie.container, 'select[name="y"]') as HTMLSelectElement).value, "sum:points")
  const col = render(h(ChartConfigFields, { config: config(), fields, t }))
  assert.ok(col.container.querySelector('select[name="csort"]') !== null)
  assert.ok(col.container.querySelector('input[value="donut"]') === null)
})

test("the chart layout applies panel changes to the state", () => {
  const seen: ViewState[] = []
  const props: DataViewerProps = {
    fields,
    data: items,
    state: { ...defaultState(), layout: "chart" },
    today: "2026-03-10",
    layouts: { chart: ChartView },
    onStateChange: (s) => void seen.push(s),
  }
  const { container } = render(h(DataViewer, props))
  assert.equal(qa(container, ".dv-chart-view rect").length, 4)
  setValue(q(container, 'select[name="chart"]'), "pie")
  assert.equal(seen[0]?.chart?.type, "pie")
  setValue(q(container, 'select[name="cgroup"]'), "team")
  assert.equal(seen[1]?.chart?.group, "team")
  check(q(container, 'input[name="cstats"][value="total"]'))
  assert.equal(seen.length, 2)
  const form = q(container, "form.dv-chart-panel") as HTMLFormElement
  setValue(q(form, 'select[name="x"]'), "team")
  assert.equal(chartFromForm(form, fields).x, "team")
})
