import { type Fields, type Item, valueKey } from "./fields.ts"

/**
 * The days that are not like the others: holidays, special days, and days a bar cannot start or end.
 * The application declares them, as it declares its fields. Days are counted from 1970-01-01.
 */

/** `holiday` and `special` are only shown; no bar starts or ends on a `disabled` day. */
export type DayKind = "holiday" | "special" | "disabled"

export type CalendarDay = { kind: DayKind; label?: string } & (
  | {
      /** `YYYY-MM-DD`, or `MM-DD` for every year. */
      date: string
      /** The last day of a range that `date` starts, `YYYY-MM-DD`. */
      until?: string
    }
  /** Every week, from 0 for Sunday to 6 for Saturday. */
  | { weekday: number }
)

export type Calendar = CalendarDay[]

export interface DayMark {
  kind: DayKind
  labels: string[]
}

const STRENGTH: Record<DayKind, number> = { special: 0, holiday: 1, disabled: 2 }

/** Says how a day is marked; a day with several entries takes the strongest kind and every name. */
export function readCalendar(calendar: Calendar): (day: number) => DayMark | undefined {
  return (day) => {
    const date = new Date(day * 86_400_000)
    const iso = date.toISOString().slice(0, 10)
    const found = calendar.filter((entry) => {
      if ("weekday" in entry) return entry.weekday === date.getUTCDay()
      if (entry.date.length === 5) return iso.endsWith(entry.date)
      return iso >= entry.date && iso <= (entry.until ?? entry.date)
    })
    const [strongest] = [...found].sort((a, b) => STRENGTH[b.kind] - STRENGTH[a.kind])
    if (!strongest) return undefined
    return { kind: strongest.kind, labels: found.flatMap((e) => (e.label ? [e.label] : [])) }
  }
}

/** A bar's days; `end` is exclusive. */
type Days = { start: number; end: number }

/** A year of closed days in a row means there is nowhere to go. */
const FAR = 366

/**
 * The days a bar may take, given the ones it wants and the ones it had: a closed first or last day is
 * passed over in the direction the bar was going. `null` when it cannot be done.
 */
export function openSpan(
  wanted: Days,
  had: Days | undefined,
  closed: (day: number) => boolean,
): Days | null {
  const open = (s: Days): boolean => !closed(s.start) && !closed(s.end - 1)
  // A new bar has no direction to go on in.
  if (!had) return open(wanted) ? { start: wanted.start, end: wanted.end } : null
  const moved = wanted.end - wanted.start === had.end - had.start
  const way = Math.sign(wanted.start - had.start || wanted.end - had.end)
  const next = { start: wanted.start, end: wanted.end }
  for (let tries = 0; tries < FAR; tries++) {
    if (moved) {
      if (open(next)) return next
      next.start += way
      next.end += way
    } else {
      // Only the end that was pulled goes on; the other stays where it was.
      const startPulled = next.start !== had.start
      const at = startPulled ? next.start : next.end - 1
      if (!closed(at)) return next.end > next.start ? next : null
      if (startPulled) next.start += way
      else next.end += way
    }
  }
  return null
}

/** What the calendar's form holds. */
export interface CalendarForm {
  kind: DayKind
  label: string
  /** `YYYY-MM-DD`. */
  date: string
  /** The last day of a range, or nothing. */
  until: string
  repeat: "once" | "yearly" | "weekly"
}

/** The entry a form asks for; `null` without a date, or with a last day before the first. */
export function newCalendarDay({
  kind,
  label,
  date,
  until,
  repeat,
}: CalendarForm): CalendarDay | null {
  if (!date || (repeat === "once" && until && until < date)) return null
  const named = label.trim() ? { kind, label: label.trim() } : { kind }
  if (repeat === "weekly") return { ...named, weekday: new Date(date).getUTCDay() }
  if (repeat === "yearly") return { ...named, date: date.slice(5) }
  return { ...named, date, ...(until ? { until } : {}) }
}

/** The first date a change would put on a disabled day, or nothing. */
export function closedDate(
  calendar: Calendar,
  fields: Fields,
  item: Item,
  patch: Record<string, unknown>,
): string | undefined {
  const mark = readCalendar(calendar)
  for (const [key, value] of Object.entries(patch)) {
    if (fields[key]?.type !== "date") continue
    const date = valueKey(fields[key], value)
    if (!date || date === valueKey(fields[key], item[key])) continue
    if (mark(Date.parse(date) / 86_400_000)?.kind === "disabled") return date
  }
  return undefined
}
