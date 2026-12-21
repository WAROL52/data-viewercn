// A large, made-up backlog to judge the interface by: long titles, many groups, missing values.
// Drawn from a fixed seed, so every load shows the same items.
import type { Calendar } from "../../src/model/calendar.ts"
import { defineFields, field, type Item } from "../../src/model/fields.ts"

const choice = (values: [string, string?][]) =>
  values.map(([value, color]) => (color ? { value, color } : { value }))

const STATUS: [string, string][] = [
  ["Backlog", "#6b7280"],
  ["Ready", "#2563eb"],
  ["In progress", "#d97706"],
  ["In review", "#7c3aed"],
  ["Done", "#16a34a"],
]
const PRIORITY: [string, string][] = [
  ["P0", "#dc2626"],
  ["P1", "#d97706"],
  ["P2", "#ca8a04"],
  ["P3", "#6b7280"],
]
const CRITICALITY: [string, string][] = [
  ["Critical", "#dc2626"],
  ["Useful", "#2563eb"],
  ["Optional", "#16a34a"],
]
const PERSONA: [string, string][] = [
  ["Product manager", "#7c3aed"],
  ["Designer", "#db2777"],
  ["Developer", "#ea580c"],
  ["Support agent", "#ca8a04"],
  ["Team lead", "#6b7280"],
  ["Executive", "#dc2626"],
  ["End user", "#0891b2"],
]
const WAVES = ["V0 · Foundations", "V1 · Search", "V2 · Billing", "V3 · Teams", "V4 · Reports"]

export const fields = defineFields({
  title: field.text({ label: "Title" }),
  assignee: field.text({ label: "Assignee" }),
  status: field.select(choice(STATUS), { label: "Status" }),
  priority: field.select(choice(PRIORITY), { label: "Priority" }),
  criticality: field.select(choice(CRITICALITY), { label: "Criticality" }),
  persona: field.select(choice(PERSONA), { label: "Persona" }),
  wave: field.select(choice(WAVES.map((w) => [w])), { label: "Wave" }),
  estimate: field.number({ label: "Estimate" }),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
})

const ACTIONS = ["View", "Create", "Approve", "Export", "Schedule", "Cancel", "Assign", "Track"]
const SUBJECTS = [
  "the release notes",
  "a webhook",
  "error reports",
  "the usage forecast",
  "search results",
  "the response time",
  "access requests",
  "API keys",
  "the plugin list",
  "feedback forms",
]
const DETAILS = [
  "",
  "",
  "",
  " (read only)",
  " for my team",
  " with the KPIs of the whole group, compared with the previous year",
]
const PEOPLE = ["Ana", "Bo", "Cy", "Dee", "Eli", "Fen", "Gus", "Hana", ""]

let seed = 42
const next = (n: number): number => {
  seed = (seed * 48271) % 2147483647
  return seed % n
}
const pick = <T>(list: T[]): T => list[next(list.length)] as T
// Now and then a value is missing, as in a real project.
const maybe = <T>(value: T): T | null => (next(12) === 0 ? null : value)
const day = (offset: number): string =>
  new Date(Date.UTC(2026, 0, 5 + offset)).toISOString().slice(0, 10)

export const items: Item[] = Array.from({ length: 240 }, (_, i) => {
  const from = next(170)
  const planned = next(8) !== 0
  return {
    id: i + 1,
    title: `[A${String(i + 1).padStart(3, "0")}] ${pick(ACTIONS)} ${pick(SUBJECTS)}${pick(DETAILS)}`,
    assignee: pick(PEOPLE),
    status: pick(STATUS)[0],
    priority: maybe(pick(PRIORITY)[0]),
    criticality: maybe(pick(CRITICALITY)[0]),
    persona: maybe(pick(PERSONA)[0]),
    wave: maybe(pick(WAVES)),
    estimate: maybe(pick([0.25, 0.5, 1, 2, 3, 5, 8, 13])),
    start: planned ? day(from) : null,
    end: planned ? day(from + 3 + next(40)) : null,
  }
})

/** An example calendar: an application declares its own. */
export const calendar: Calendar = [
  { weekday: 0, kind: "disabled", label: "Weekend" },
  { weekday: 6, kind: "disabled", label: "Weekend" },
  { date: "01-01", kind: "holiday", label: "New Year" },
  { date: "05-01", kind: "holiday", label: "Labour Day" },
  { date: "2026-03-12", kind: "disabled", label: "Office closed" },
  { date: "2026-03-18", until: "2026-03-19", kind: "special", label: "Team seminar" },
  { date: "2026-03-25", kind: "special", label: "Release" },
]
