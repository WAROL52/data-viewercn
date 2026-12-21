import assert from "node:assert/strict"
import { test } from "vitest"
import { type Calendar, closedDate, newCalendarDay, openSpan, readCalendar } from "./calendar.ts"
import { field } from "./fields.ts"
import { toDay } from "./roadmap.ts"

const calendar: Calendar = [
  { weekday: 0, kind: "holiday" },
  { date: "05-01", kind: "holiday", label: "Labour Day" },
  { date: "2026-05-01", kind: "special", label: "Release" },
  { date: "2026-03-12", until: "2026-03-13", kind: "disabled", label: "Office closed" },
  { date: "03-13", kind: "special" },
]
const at = readCalendar(calendar)
const day = toDay

test("a day is marked by a date, a range, a yearly date or a weekday", () => {
  assert.equal(at(day("2026-03-10")), undefined)
  assert.deepEqual(at(day("2026-03-15")), { kind: "holiday", labels: [] })
  assert.deepEqual(at(day("2027-05-01")), { kind: "holiday", labels: ["Labour Day"] })
  // Two entries on a day: the stronger kind wins, and every name is kept.
  assert.deepEqual(at(day("2026-05-01")), { kind: "holiday", labels: ["Labour Day", "Release"] })
  assert.deepEqual(at(day("2026-03-13")), { kind: "disabled", labels: ["Office closed"] })
  assert.equal(at(day("2027-03-12")), undefined)
})

const closed = (d: number) => at(d)?.kind === "disabled"
const span = (from: string, last: string) => ({ start: day(from), end: day(last) + 1 })

test("a new bar is not drawn on a disabled day", () => {
  const open = span("2026-03-10", "2026-03-10")
  assert.deepEqual(openSpan(open, undefined, closed), open)
  assert.equal(openSpan(span("2026-03-12", "2026-03-12"), undefined, closed), null)
})

test("a moved bar goes on, the way it was going, until both its ends are open", () => {
  assert.deepEqual(
    openSpan(span("2026-03-11", "2026-03-12"), span("2026-03-10", "2026-03-11"), closed),
    span("2026-03-14", "2026-03-15"),
  )
  assert.deepEqual(
    openSpan(span("2026-03-13", "2026-03-14"), span("2026-03-14", "2026-03-15"), closed),
    span("2026-03-10", "2026-03-11"),
  )
  // Over a disabled day is fine.
  const over = span("2026-03-11", "2026-03-14")
  assert.deepEqual(openSpan(over, span("2026-03-10", "2026-03-13"), closed), over)
})

test("a resized end skips the disabled days, and stays put when there is nowhere to go", () => {
  const was = span("2026-03-10", "2026-03-11")
  assert.deepEqual(
    openSpan(span("2026-03-10", "2026-03-12"), was, closed),
    span("2026-03-10", "2026-03-14"),
  )
  assert.deepEqual(
    openSpan(span("2026-03-13", "2026-03-15"), span("2026-03-15", "2026-03-15"), closed),
    span("2026-03-11", "2026-03-15"),
  )
  // Shortening onto a disabled start would leave no day.
  assert.equal(
    openSpan(span("2026-03-13", "2026-03-13"), span("2026-03-11", "2026-03-13"), closed),
    null,
  )
  assert.equal(
    openSpan(span("2026-03-10", "2026-03-12"), was, () => true),
    null,
  )
})

test("a new entry comes from a date, a last day and how it repeats", () => {
  const form = {
    kind: "special",
    label: " Release ",
    date: "2026-03-18",
    until: "",
    repeat: "once",
  } as const
  assert.deepEqual(newCalendarDay(form), { kind: "special", label: "Release", date: "2026-03-18" })
  assert.deepEqual(newCalendarDay({ ...form, label: "", until: "2026-03-20" }), {
    kind: "special",
    date: "2026-03-18",
    until: "2026-03-20",
  })
  // Repeated entries are one day: the last day is left out.
  assert.deepEqual(newCalendarDay({ ...form, label: "", until: "2026-03-20", repeat: "yearly" }), {
    kind: "special",
    date: "03-18",
  })
  assert.deepEqual(newCalendarDay({ ...form, label: "", repeat: "weekly" }), {
    kind: "special",
    weekday: 3,
  })
  assert.equal(newCalendarDay({ ...form, date: "" }), null)
  assert.equal(newCalendarDay({ ...form, until: "2026-03-17" }), null)
})

test("a change is refused when it puts a date on a disabled day", () => {
  const fields = { due: field.date(), title: field.text() }
  const item = { id: 1, due: "2026-03-12", title: "a" }
  const refused = (patch: Record<string, unknown>) => closedDate(calendar, fields, item, patch)
  assert.equal(refused({ due: "2026-03-13" }), "2026-03-13")
  assert.equal(refused({ due: "2026-03-10" }), undefined)
  // A date it already had does not stop the rest of the change.
  assert.equal(refused({ due: "2026-03-12", title: "2026-03-13" }), undefined)
  assert.equal(refused({ due: null }), undefined)
})
