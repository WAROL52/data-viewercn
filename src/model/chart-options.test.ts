import { expect, test } from "vitest"
import { buildChartModel, chartOptions, NEUTRAL, niceScale, OTHER_KEY } from "./chart.ts"
import { CHART_TYPES, resolveChart } from "./state.ts"

test("the value axis ends on a round number, with even steps", () => {
  expect(niceScale(60)).toEqual({ max: 60, ticks: [0, 10, 20, 30, 40, 50, 60] })
  expect(niceScale(51)).toEqual({ max: 60, ticks: [0, 10, 20, 30, 40, 50, 60] })
  expect(niceScale(8)).toEqual({ max: 8, ticks: [0, 2, 4, 6, 8] })
  expect(niceScale(1300)).toEqual({ max: 1400, ticks: [0, 200, 400, 600, 800, 1000, 1200, 1400] })
  expect(niceScale(0.3)).toEqual({ max: 0.3, ticks: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3] })
  expect(niceScale(0)).toEqual({ max: 1, ticks: [0, 1] })
})

test("each type has its own options", () => {
  expect(chartOptions("column")).toEqual({
    group: true,
    sort: true,
    maxSlices: false,
    flags: ["values", "legend", "legendValues", "dataTable"],
  })
  expect(chartOptions("stacked-bar").flags).toContain("percent")
  expect(chartOptions("line").flags).toContain("points")
  expect(chartOptions("pie")).toEqual({
    group: false,
    sort: false,
    maxSlices: true,
    flags: ["donut", "percentLabels", "legend", "legendValues", "dataTable"],
  })
  for (const type of CHART_TYPES) expect(chartOptions(type).flags).toContain("legend")
})

test("items without a value, and the rest merged, are drawn in grey", () => {
  const fields = { status: { type: "select" }, team: { type: "select" } } as const
  const items = [
    { id: 1, status: "a", team: "x" },
    { id: 2, status: "b", team: null },
    { id: 3, status: "c", team: null },
  ]
  const grouped = buildChartModel(items, fields, resolveChart({ group: "team" }, fields))
  expect(grouped.series.find((s) => s.key === "")?.color).toBe(NEUTRAL)
  const plain = buildChartModel(items, fields, resolveChart({}, fields))
  expect(plain.series[0]?.color).not.toBe(NEUTRAL)
  const pie = buildChartModel(items, fields, resolveChart({ type: "pie", maxSlices: 2 }, fields))
  expect(pie.slices.find((s) => s.key === OTHER_KEY)?.color).toBe(NEUTRAL)
})

test("a grouped chart shows its legend unless told otherwise", () => {
  const fields = { status: { type: "select" }, team: { type: "select" } } as const
  expect(resolveChart({}, fields).flags).toEqual(["values"])
  expect(resolveChart({ group: "team" }, fields).flags).toEqual(["values", "legend"])
  expect(resolveChart({ group: "team", flags: [] }, fields).flags).toEqual([])
})
