import assert from "node:assert/strict"
import { test } from "node:test"
import { field } from "./fields.ts"
import { addDays, buildRoadmap, dateFieldKeys, roadmapPatch } from "./roadmap.ts"
import { defaultState, type Zoom } from "./state.ts"

const fields = {
  team: field.select([{ value: "a" }, { value: "b" }]),
  start: field.date(),
  end: field.date(),
}
const items = [
  { id: 1, team: "a", start: "2026-03-01", end: "2026-03-10" },
  { id: 2, team: "b", start: "2026-03-05", end: null },
  { id: 3, team: "a", start: null, end: "2026-03-20" },
  { id: 4, team: "a", start: "2026-03-15", end: "2026-03-01" },
  { id: 5, team: "a", start: null, end: null },
  { id: 6, team: "a", start: "garbage", end: null },
]

test("date helpers", () => {
  assert.equal(addDays("2026-02-27", 3), "2026-03-02")
  assert.deepEqual(dateFieldKeys(fields), ["start", "end"])
})

test("bars are placed on the time scale", () => {
  const r = buildRoadmap(items, fields, { ...defaultState(), zoom: "day" }, "2026-03-10")
  assert.equal(r.startKey, "start")
  assert.equal(r.endKey, "end")
  assert.equal(r.rangeStart, "2026-02-28")
  assert.equal(r.rangeEnd, "2026-03-21")
  const bars = r.rows[0]?.bars ?? []
  assert.deepEqual(
    bars.map((b) => [b.start, b.end]),
    [
      ["2026-03-01", "2026-03-10"],
      ["2026-03-05", "2026-03-05"],
      ["2026-03-20", "2026-03-20"],
      ["2026-03-15", "2026-03-15"],
    ],
  )
  assert.equal(r.unscheduled.length, 2)
  assert.ok(Math.abs((bars[0]?.left ?? 0) - (1 / 22) * 100) < 1e-9)
  assert.ok(Math.abs((bars[0]?.width ?? 0) - (10 / 22) * 100) < 1e-9)
  assert.notEqual(r.today, null)
  assert.equal(r.ticks.length, 22)
})

test("ticks follow the zoom level", () => {
  const ticks = (zoom: Zoom) =>
    buildRoadmap(items, fields, { ...defaultState(), zoom }, "2026-03-10").ticks.map((t) => t.date)
  assert.deepEqual(ticks("week").slice(0, 2), ["2026-02-16", "2026-02-23"])
  assert.deepEqual(ticks("month").slice(0, 3), ["2026-01-01", "2026-02-01", "2026-03-01"])
  assert.deepEqual(ticks("quarter").slice(0, 2), ["2025-10-01", "2026-01-01"])
  assert.deepEqual(ticks("year").slice(0, 2), ["2025-01-01", "2026-01-01"])
})

test("groups make several rows, and today can be out of range", () => {
  const r = buildRoadmap(
    items,
    fields,
    { ...defaultState(), group: "team", zoom: "day" },
    "2030-01-01",
  )
  assert.deepEqual(
    r.rows.map((x) => x.key),
    ["a", "b"],
  )
  assert.equal(r.rows[0]?.bars.length, 3)
  assert.equal(r.today, null)
})

test("with no scheduled item the range is around today; with no date field nothing is scheduled", () => {
  const r = buildRoadmap([], fields, { ...defaultState(), zoom: "day" }, "2026-03-10")
  assert.equal(r.rangeStart, "2026-03-09")
  assert.equal(r.rows[0]?.bars.length, 0)
  const none = buildRoadmap([{ id: 1 }], { title: field.text() }, defaultState(), "2026-03-10")
  assert.equal(none.startKey, undefined)
  assert.equal(none.unscheduled.length, 1)
  const chosen = buildRoadmap(
    items,
    fields,
    { ...defaultState(), start: "end", end: "end" },
    "2026-03-10",
  )
  assert.equal(chosen.startKey, "end")
  const single = buildRoadmap(items, { d: field.date() }, defaultState(), "2026-03-10")
  assert.equal(single.endKey, "d")
})

test("roadmapPatch moves and resizes", () => {
  const r = buildRoadmap(items, fields, defaultState(), "2026-03-10")
  const bar = { start: "2026-03-01", end: "2026-03-10" }
  assert.deepEqual(roadmapPatch(r, bar, "move", 2), { start: "2026-03-03", end: "2026-03-12" })
  assert.deepEqual(roadmapPatch(r, bar, "start", -1), { start: "2026-02-28" })
  assert.deepEqual(roadmapPatch(r, bar, "end", 3), { end: "2026-03-13" })
  assert.deepEqual(roadmapPatch(r, bar, "start", 20), { start: "2026-03-10" })
  assert.deepEqual(roadmapPatch(r, bar, "end", -20), { end: "2026-03-01" })
  const bare = buildRoadmap([], { t: field.text() }, defaultState(), "2026-03-10")
  assert.deepEqual(roadmapPatch(bare, bar, "move", 1), {})
  assert.deepEqual(roadmapPatch(bare, bar, "start", 20), {})
  assert.deepEqual(roadmapPatch(bare, bar, "end", -20), {})
})
