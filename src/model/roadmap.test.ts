import assert from "node:assert/strict"
import { test } from "vitest"
import { field, type Item } from "./fields.ts"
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
import { defaultState, type ViewState, type Zoom } from "./state.ts"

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

const build = (extra: Partial<ViewState> = {}, today = "2026-03-10", list: Item[] = items) =>
  buildRoadmap(list, fields, { ...defaultState(), zoom: "day", ...extra }, today)

test("every item has a row in the view's order, with a bar when it has a date", () => {
  const r = build()
  assert.equal(r.startKey, "start")
  assert.equal(r.endKey, "end")
  assert.deepEqual(
    r.rows[0]?.entries.map((e) => [e.item.id, e.start, e.end]),
    [
      [1, "2026-03-01", "2026-03-10"],
      [2, "2026-03-05", "2026-03-05"],
      [3, "2026-03-20", "2026-03-20"],
      [4, "2026-03-15", "2026-03-15"],
      [5, undefined, undefined],
      [6, undefined, undefined],
    ],
  )
})

test("the range holds every date and today, with room around them that grows with the zoom", () => {
  const r = build()
  assert.equal(r.rangeStart, "2026-01-30")
  assert.equal(r.rangeEnd, "2026-04-19")
  assert.equal(r.days, 80)
  assert.equal(r.today, (39 / 80) * 100)
  assert.equal(build({}, "2030-01-01").rangeEnd, "2030-01-31")
  assert.equal(build({ zoom: "year" }).rangeStart, "2024-03-01")
})

test("the scale has a row of periods over a row of days, weeks or months", () => {
  const of = (zoom: Zoom) => {
    const r = build({ zoom })
    return [r.periods.map((t) => t.date), r.ticks.map((t) => t.date)] as const
  }
  const [months, days] = of("day")
  assert.deepEqual(months, ["2026-01-30", "2026-02-01", "2026-03-01", "2026-04-01"])
  assert.equal(days.length, 80)
  assert.deepEqual(of("week")[1].slice(0, 2), ["2025-12-31", "2026-01-01"])
  assert.deepEqual(of("month")[0].slice(0, 2), ["2025-11-01", "2025-12-01"])
  assert.equal(of("month")[1][0], "2025-11-01")
  assert.deepEqual(of("quarter")[1].slice(0, 2), ["2025-06-04", "2025-06-09"])
  assert.deepEqual(of("year")[0].slice(0, 2), ["2024-03-01", "2025-01-01"])
  assert.deepEqual(of("year")[1].slice(0, 2), ["2024-03-01", "2024-04-01"])
  assert.equal(build({ zoom: "month" }).periods[0]?.left, 0)
})

test("markers are the days of the chosen date fields, once each with their items", () => {
  assert.deepEqual(build().markers, [])
  const r = build({ markers: ["end", "nope"] })
  assert.deepEqual(
    r.markers.map((m) => [m.field, m.date, m.items.map((i) => i.id)]),
    [
      ["end", "2026-03-01", [4]],
      ["end", "2026-03-10", [1]],
      ["end", "2026-03-20", [3]],
    ],
  )
})

test("groups make several rows", () => {
  const r = build({ group: "team" })
  assert.deepEqual(
    r.rows.map((x) => [x.key, x.entries.length]),
    [
      ["a", 5],
      ["b", 1],
    ],
  )
})

test("the date fields are chosen, or left out", () => {
  const none = buildRoadmap([{ id: 1 }], { title: field.text() }, defaultState(), "2026-03-10")
  assert.equal(none.startKey, undefined)
  assert.equal(none.rows[0]?.entries[0]?.start, undefined)
  assert.equal(build({ start: "end", end: "end" }).startKey, "end")
  const noStart = build({ start: "" })
  assert.equal(noStart.startKey, undefined)
  assert.equal(noStart.endKey, "end")
  assert.equal(noStart.rows[0]?.entries[0]?.start, "2026-03-10")
  const noEnd = build({ end: "" })
  assert.equal(noEnd.endKey, undefined)
  assert.equal(noEnd.rows[0]?.entries[0]?.end, "2026-03-01")
  const single = buildRoadmap(items, { d: field.date() }, defaultState(), "2026-03-10")
  assert.equal(single.endKey, "d")
})

test("day numbers round-trip with dates", () => {
  assert.equal(fromDay(toDay("2026-03-10")), "2026-03-10")
  assert.equal(toDay("2026-03-11") - toDay("2026-03-10"), 1)
})

test("the scale gives each item a track, and a span in days with an exclusive end", () => {
  const scale = roadmapScale(build({ group: "team" }))
  assert.deepEqual(scale.tracks, ["1", "3", "4", "5", "6", "2"])
  assert.equal(scale.min, toDay("2026-01-30"))
  assert.equal(scale.max, toDay("2026-04-19") + 1)
  assert.deepEqual(scale.spans[0], {
    id: "1",
    track: "1",
    start: toDay("2026-03-01"),
    end: toDay("2026-03-10") + 1,
  })
  assert.equal(scale.spans.length, 4)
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
