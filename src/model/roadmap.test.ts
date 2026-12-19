import assert from "node:assert/strict"
import { test } from "vitest"
import { field } from "./fields.ts"
import {
  addDays,
  buildRoadmap,
  dateFieldKeys,
  fromDay,
  roadmapScale,
  spanItemPatch,
  spanPatch,
  toDay,
} from "./roadmap.ts"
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

test("day numbers round-trip with dates", () => {
  assert.equal(fromDay(toDay("2026-03-10")), "2026-03-10")
  assert.equal(toDay("2026-03-11") - toDay("2026-03-10"), 1)
})

test("the scale gives spans in days, with an exclusive end, per track", () => {
  const r = buildRoadmap(
    items,
    fields,
    { ...defaultState(), zoom: "day", group: "team" },
    "2026-03-10",
  )
  const scale = roadmapScale(r)
  assert.deepEqual(scale.tracks, ["a", "b"])
  assert.equal(scale.min, toDay("2026-02-28"))
  assert.equal(scale.max, toDay("2026-03-21") + 1)
  const first = scale.spans[0]
  assert.deepEqual(first, {
    id: "1",
    track: "a",
    start: toDay("2026-03-01"),
    end: toDay("2026-03-10") + 1,
  })
  assert.equal(scale.spans.find((s) => s.id === "2")?.end, toDay("2026-03-05") + 1)
})

test("spanPatch writes both date fields, and nothing without a date field", () => {
  const r = buildRoadmap(items, fields, defaultState(), "2026-03-10")
  const patch = spanPatch(r, { start: toDay("2026-03-03"), end: toDay("2026-03-12") + 1 })
  assert.deepEqual(patch, { start: "2026-03-03", end: "2026-03-12" })
  const bare = buildRoadmap([], { t: field.text() }, defaultState(), "2026-03-10")
  assert.deepEqual(spanPatch(bare, { start: 1, end: 2 }), {})
})

test("spanItemPatch writes the dates, the group when the track changed, and unschedules a deleted bar", () => {
  const r = buildRoadmap(items, fields, defaultState(), "2026-03-10")
  const item = { id: 1, team: "a" }
  const span = { start: toDay("2026-03-03"), end: toDay("2026-03-05") + 1, track: "a" }
  assert.deepEqual(spanItemPatch(r, fields, item, span, "team"), {
    start: "2026-03-03",
    end: "2026-03-05",
  })
  assert.deepEqual(spanItemPatch(r, fields, item, { ...span, track: "b" }, "team"), {
    start: "2026-03-03",
    end: "2026-03-05",
    team: "b",
  })
  assert.deepEqual(spanItemPatch(r, fields, item, { ...span, track: "" }, "team").team, null)
  assert.deepEqual(spanItemPatch(r, fields, item, span, undefined), {
    start: "2026-03-03",
    end: "2026-03-05",
  })
  assert.deepEqual(spanItemPatch(r, fields, item, undefined, "team"), { start: null, end: null })
  const bare = buildRoadmap([], { t: field.text() }, defaultState(), "2026-03-10")
  assert.deepEqual(spanItemPatch(bare, fields, item, undefined, undefined), {})
})
