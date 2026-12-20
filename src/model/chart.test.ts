import assert from "node:assert/strict"
import { test } from "vitest"
import { buildChartModel, CHART_COLORS, isStacked, NEUTRAL, OTHER_KEY } from "./chart.ts"
import { field } from "./fields.ts"
import type { ChartConfig } from "./state.ts"

const fields = {
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number(),
  due: field.date(),
}
const items = [
  { status: "todo", team: "a", points: 3, due: "2026-03-02" },
  { status: "todo", team: "b", points: 5, due: "2026-03-20" },
  { status: "done", team: "a", points: 2, due: "2026-04-01" },
  { status: "", team: "a", points: 10, due: null },
]
const base: ChartConfig = {
  type: "column",
  x: "status",
  y: { op: "count" },
  flags: [],
  stats: [],
  sort: "none",
}

test("a simple count by category", () => {
  const m = buildChartModel(items, fields, base)
  assert.deepEqual(m.categories, [
    { key: "todo", label: "To do", color: "red" },
    { key: "done", label: "done", color: CHART_COLORS[1] },
    { key: "", label: "", color: NEUTRAL },
  ])
  assert.equal(m.series.length, 1)
  assert.deepEqual(m.series[0]?.values, [2, 1, 1])
  assert.equal(m.series[0]?.label, "count")
  assert.equal(m.series[0]?.color, CHART_COLORS[0])
  assert.equal(m.total, 4)
  assert.equal(m.max, 2)
})

test("grouping creates one series per value, colored by option or palette", () => {
  const m = buildChartModel(items, fields, {
    ...base,
    group: "team",
    y: { op: "sum", field: "points" },
  })
  assert.deepEqual(
    m.series.map((s) => s.key),
    ["a", "b"],
  )
  assert.deepEqual(m.series[0]?.values, [3, 2, 10])
  assert.deepEqual(m.series[1]?.values, [5, 0, 0])
  assert.equal(m.series[1]?.color, CHART_COLORS[1])
  const colored = buildChartModel(items, fields, { ...base, x: "team", group: "status" })
  assert.equal(colored.series[0]?.color, "red")
  assert.equal(colored.series[2]?.label, "")
})

test("stacked max, percent and sorting", () => {
  const stacked: ChartConfig = {
    ...base,
    type: "stacked-column",
    group: "team",
    y: { op: "sum", field: "points" },
  }
  assert.equal(isStacked("stacked-bar"), true)
  assert.equal(isStacked("line"), false)
  assert.equal(buildChartModel(items, fields, stacked).max, 10)
  const percent = buildChartModel(items, fields, { ...stacked, flags: ["percent"] })
  assert.deepEqual(percent.series[0]?.values, [37.5, 100, 100])
  assert.equal(percent.max, 100)
  const zero = buildChartModel([{ status: "x" }], fields, { ...stacked, flags: ["percent"] })
  assert.deepEqual(zero.series[0]?.values, [0])
  const desc = buildChartModel(items, fields, {
    ...base,
    sort: "desc",
    y: { op: "sum", field: "points" },
  })
  assert.deepEqual(
    desc.categories.map((c) => c.key),
    ["", "todo", "done"],
  )
  const asc = buildChartModel(items, fields, {
    ...base,
    sort: "asc",
    y: { op: "sum", field: "points" },
  })
  assert.deepEqual(
    asc.categories.map((c) => c.key),
    ["done", "todo", ""],
  )
})

test("date categories are bucketed by month", () => {
  const m = buildChartModel(items, fields, { ...base, x: "due" })
  assert.deepEqual(
    m.categories.map((c) => c.key),
    ["2026-03", "2026-04", ""],
  )
  assert.equal(m.categories[0]?.label, "Mar 2026")
  assert.deepEqual(m.series[0]?.values, [2, 1, 1])
  const grouped = buildChartModel(items, fields, { ...base, x: "status", group: "due" })
  assert.deepEqual(
    grouped.series.map((s) => s.key),
    ["2026-03", "2026-04", ""],
  )
})

test("pie slices are sorted and merged into Other", () => {
  const m = buildChartModel(items, fields, {
    ...base,
    type: "pie",
    y: { op: "sum", field: "points" },
  })
  assert.deepEqual(
    m.slices.map((s) => s.value),
    [10, 8, 2],
  )
  assert.equal(m.slices[0]?.percent, 50)
  const merged = buildChartModel(items, fields, { ...base, type: "pie", maxSlices: 1 })
  assert.deepEqual(
    merged.slices.map((s) => s.key),
    ["todo", OTHER_KEY],
  )
  assert.equal(merged.slices[1]?.value, 2)
  assert.equal(merged.slices[1]?.percent, 50)
  const noMerge = buildChartModel(items, fields, { ...base, type: "pie", maxSlices: 9 })
  assert.equal(noMerge.slices.length, 3)
  const emptyMerged = buildChartModel([{ status: "a" }, { status: "b" }], fields, {
    ...base,
    type: "pie",
    maxSlices: 1,
    y: { op: "sum", field: "points" },
  })
  assert.equal(emptyMerged.slices[1]?.percent, 0)
})

test("stats", () => {
  const m = buildChartModel(items, fields, {
    ...base,
    y: { op: "sum", field: "points" },
    stats: ["total", "count", "average", "median", "min", "max", "topShare"],
  })
  const get = (id: string) => m.stats.find((s) => s.id === id)?.value
  assert.equal(get("total"), 20)
  assert.equal(get("count"), 4)
  assert.ok(Math.abs((get("average") as number) - 20 / 3) < 1e-9)
  assert.equal(get("median"), 8)
  assert.equal(get("min"), 2)
  assert.equal(get("max"), 10)
  assert.equal(get("topShare"), 50)
  const even = buildChartModel(items.slice(0, 3), fields, { ...base, x: "team", stats: ["median"] })
  assert.equal(even.stats[0]?.value, 1.5)
})

test("an empty data set gives empty numbers", () => {
  const m = buildChartModel([], fields, {
    ...base,
    type: "pie",
    stats: ["average", "median", "min", "max", "topShare"],
  })
  assert.deepEqual(
    m.stats.map((s) => s.value),
    [0, 0, 0, 0, 0],
  )
  assert.equal(m.max, 0)
  assert.deepEqual(m.slices, [])
  const dateMax = buildChartModel(items, fields, { ...base, y: { op: "max", field: "due" } })
  assert.deepEqual(dateMax.series[0]?.values, [0, 0, 0])
})
