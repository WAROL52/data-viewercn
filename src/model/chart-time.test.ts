import { expect, test } from "vitest"
import { buildChartModel } from "./chart.ts"
import { sliceItems } from "./engine.ts"
import { dateBucket, field, formatBucket, unitOfBucket } from "./fields.ts"
import { parseState, resolveChart, serializeState } from "./state.ts"

const fields = {
  status: { type: "select" },
  start: field.date({ label: "Start" }),
  done: field.date({ label: "Done" }),
  points: field.number(),
} as const
const items = [
  { id: 1, status: "a", start: "2025-12-29", done: "2026-01-05", points: 3 },
  { id: 2, status: "a", start: "2026-01-02", done: null, points: 5 },
  { id: 3, status: "b", start: "2026-04-10", done: "2026-04-01", points: 1 },
  { id: 4, status: "b", start: null, done: null, points: 1 },
  { id: 5, status: "b", start: "2027-01-01", done: null, points: 1 },
]

test("a day falls in a week, a month, a quarter and a year", () => {
  const units = ["day", "week", "month", "quarter", "year"] as const
  const keys = units.map((unit) => dateBucket("2025-12-29", unit))
  // The last days of a year can belong to the first week of the next.
  expect(keys).toEqual(["2025-12-29", "2026-W01", "2025-12", "2025-Q4", "2025"])
  expect(keys.map(unitOfBucket)).toEqual([...units])
  expect(dateBucket("", "week")).toBe("")
})

test("a bucket is written in the reader's language", () => {
  const keys = ["2026-03-04", "2026-W10", "2026-03", "2026-Q1", "2026", ""]
  expect(keys.map((k) => formatBucket(k, "en"))).toEqual([
    "Mar 4, 2026",
    "W10 2026",
    "Mar 2026",
    "Q1 2026",
    "2026",
    "",
  ])
  expect(formatBucket("2026-W10", "fr")).toBe("S10 2026")
  expect(formatBucket("2026-Q1", "fr")).toBe("T1 2026")
})

test("dates are gathered by the unit asked for, months otherwise", () => {
  const of = (bucket?: "quarter") =>
    buildChartModel(
      items,
      fields,
      resolveChart({ x: "start", ...(bucket ? { bucket } : {}) }, fields),
    )
  expect(of().categories.map((c) => c.label)).toEqual([
    "Dec 2025",
    "Jan 2026",
    "Apr 2026",
    "Jan 2027",
    "",
  ])
  expect(of("quarter").categories.map((c) => c.key)).toEqual([
    "2025-Q4",
    "2026-Q1",
    "2026-Q2",
    "2027-Q1",
    "",
  ])
  const grouped = buildChartModel(
    items,
    fields,
    resolveChart({ x: "status", group: "start", bucket: "year" }, fields),
  )
  expect(grouped.series.map((s) => s.label)).toEqual(["2025", "2026", "2027", ""])
})

test("a slice on a bucket keeps the days that fall in it", () => {
  const ids = (value: string) => sliceItems(items, fields, "start", value).map((i) => i.id)
  expect(ids("2026-W01")).toEqual([1, 2])
  expect(ids("2026-Q2")).toEqual([3])
  expect(ids("2025")).toEqual([1])
  expect(ids("2026-01-02")).toEqual([2])
  expect(ids("")).toEqual([4])
})

const burnup = (extra: object = {}, today = "2026-04-15") =>
  buildChartModel(items, fields, resolveChart({ type: "burnup", ...extra }, fields), { today })

test("a burn-up says what is done and what is left, day after day", () => {
  const model = burnup({ bucket: "month" })
  expect(model.config).toMatchObject({ x: "start", done: "done" })
  expect(model.categories.map((c) => c.key)).toEqual([
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
  ])
  expect(model.series.map((s) => [s.key, s.values])).toEqual([
    ["done", [0, 1, 1, 1, 2]],
    ["open", [1, 1, 1, 1, 1]],
  ])
  // What the whole project holds, at the end.
  expect(model.total).toBe(3)
  expect(model.max).toBe(3)
})

test("a burn-up can weigh items, or go without a closing date", () => {
  const points = burnup({ y: { op: "sum", field: "points" }, bucket: "year" })
  expect(points.series.map((s) => s.values)).toEqual([
    [0, 4],
    [3, 5],
  ])
  const open = burnup({ done: "", bucket: "year" })
  expect(open.series[0]?.values).toEqual([0, 0])
  expect(open.series[1]?.values).toEqual([1, 3])
})

test("the period and the unit of a burn-up", () => {
  const span = (period: string, today?: string) => {
    const keys = burnup({ period }, today).categories.map((c) => c.key)
    return [keys.length, keys[0], keys.at(-1)]
  }
  expect(span("2w")).toEqual([14, "2026-04-02", "2026-04-15"])
  expect(span("1m")).toEqual([32, "2026-03-15", "2026-04-15"])
  expect(span("3m")).toEqual([14, "2026-W03", "2026-W16"])
  // Everything: weeks while there are few, then months, then quarters.
  expect(span("max")).toEqual([16, "2026-W01", "2026-W16"])
  expect(span("max", "2027-06-01")[1]).toBe("2025-12")
  expect(span("max", "2030-06-01")[1]).toBe("2025-Q4")
  // Too many days to draw: the unit grows until they fit.
  expect(burnup({ bucket: "day" }, "2030-06-01").categories[0]?.key).toBe("2026-W01")
})

test("a burn-up of items that all start later, or have no date, is empty", () => {
  const undated = buildChartModel([{ id: 1 }], fields, resolveChart({ type: "burnup" }, fields))
  expect(undated.categories).toEqual([])
  expect(burnup({}, "2020-01-01").categories).toEqual([])
})

test("the unit, the closing date and the period go in the address", () => {
  const state = parseState(
    { chart: "burnup", x: "start", cbucket: "week", cdone: "-", cperiod: "3m" },
    fields,
  )
  expect(state.chart).toMatchObject({ bucket: "week", done: "", period: "3m" })
  const written = serializeState(state)
  expect([written.get("cbucket"), written.get("cdone"), written.get("cperiod")]).toEqual([
    "week",
    "-",
    "3m",
  ])
  const chosen = serializeState(parseState({ cdone: "done" }, fields))
  expect(chosen.get("cdone")).toBe("done")
  expect(
    parseState({ cbucket: "eon", cperiod: "max", cdone: "nope" }, fields).chart,
  ).toBeUndefined()
})
