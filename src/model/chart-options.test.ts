import { expect, test } from "vitest"
import { buildChartModel, chartOptions, NEUTRAL, OTHER_KEY } from "./chart.ts"
import { CHART_TYPES, resolveChart } from "./state.ts"

test("each type has its own options", () => {
  expect(chartOptions("column")).toEqual({
    group: true,
    sort: true,
    maxSlices: false,
    flags: ["values", "average", "zoom", "legend", "legendValues", "dataTable"],
    styles: ["background", "pill", "gradient", "segments"],
  })
  expect(chartOptions("stacked-bar").flags).toContain("percent")
  expect(chartOptions("line").flags).toContain("points")
  expect(chartOptions("pie")).toEqual({
    group: false,
    sort: false,
    maxSlices: true,
    flags: ["donut", "centerTotal", "percentLabels", "legend", "legendValues", "dataTable"],
    styles: ["background", "pill", "gradient", "segments", "inside"],
  })
  expect(chartOptions("area").flags).toContain("stack")
  // Cells and tiles name themselves.
  for (const type of CHART_TYPES)
    expect(chartOptions(type).flags.includes("legend")).toBe(
      !["heatmap", "treemap", "sunburst", "sankey", "calendar", "gauge"].includes(type),
    )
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
