/** Roadmap model (Q19): items as bars on a time scale. All dates are `YYYY-MM-DD`. */
import { type Group, groupItems } from "./engine.ts"
import type { Fields, Item } from "./fields.ts"
import { valueKey } from "./fields.ts"
import type { ViewState, Zoom } from "./state.ts"

const DAY = 86_400_000
export const toDay = (iso: string): number => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY)
export const fromDay = (days: number): string => new Date(days * DAY).toISOString().slice(0, 10)

export function addDays(iso: string, n: number): string {
  return fromDay(toDay(iso) + n)
}

const validDay = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

/** An item and its days; without them it is not scheduled. */
export interface RoadmapEntry {
  item: Item
  start?: string
  end?: string
}
export interface RoadmapRow {
  key: string
  label: string
  entries: RoadmapEntry[]
}
export interface RoadmapTick {
  date: string
  left: number
}
/** A day the items have in a date field that marks the timeline. */
export interface RoadmapMarker {
  field: string
  date: string
  left: number
  items: Item[]
}
export interface Roadmap {
  startKey: string | undefined
  endKey: string | undefined
  rangeStart: string
  rangeEnd: string
  /** How many days the range covers. */
  days: number
  /** The months or years over the scale. */
  periods: RoadmapTick[]
  /** The days, weeks or months under them. */
  ticks: RoadmapTick[]
  /** Percent position of today. */
  today: number
  markers: RoadmapMarker[]
  rows: RoadmapRow[]
}

export function dateFieldKeys(fields: Fields): string[] {
  return Object.keys(fields).filter((k) => fields[k]?.type === "date")
}

type Unit = "day" | "week" | "month" | "year"

/** What each zoom puts on the two rows of the scale, and the days kept around the data. */
const SCALES: Record<Zoom, { period: Unit; tick: Unit; pad: number }> = {
  day: { period: "month", tick: "day", pad: 30 },
  week: { period: "month", tick: "day", pad: 60 },
  month: { period: "month", tick: "day", pad: 120 },
  quarter: { period: "month", tick: "week", pad: 270 },
  year: { period: "year", tick: "month", pad: 730 },
}

/** The first day of every unit of the range, the range's own first day standing for the first. */
function unitDates(from: string, to: string, unit: Unit): string[] {
  const start = new Date(`${from}T00:00:00Z`)
  const next = (d: Date): Date => {
    if (unit === "day") return new Date(d.getTime() + DAY)
    if (unit === "week") return new Date(d.getTime() + (7 - ((d.getUTCDay() + 6) % 7)) * DAY)
    if (unit === "month") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
    return new Date(Date.UTC(d.getUTCFullYear() + 1, 0, 1))
  }
  const out: string[] = []
  for (let d = start; d.getTime() / DAY <= toDay(to); d = next(d))
    out.push(d.toISOString().slice(0, 10))
  return out
}

/** The date fields a roadmap reads. */
export interface RoadmapDates {
  start?: string
  end?: string
  /** Those whose days mark the scale. */
  markers: string[]
}

/** What a roadmap needs of all the items, whichever of their rows are there. */
export interface RoadmapSummary {
  /** The first and last day of any bar. */
  first?: string
  last?: string
  /** The items marking each day of each marker field, by field then day. */
  markers: { field: string; date: string; items: Item[] }[]
}

export function roadmapDates(fields: Fields, state: ViewState): RoadmapDates {
  const dates = dateFieldKeys(fields)
  // An empty key is a date the view goes without.
  const start = (state.start ?? dates[0]) || undefined
  const end = (state.end ?? dates[1] ?? start) || undefined
  return {
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    markers: (state.markers ?? []).filter((key) => dates.includes(key)),
  }
}

const readDay = (fields: Fields, item: Item, key: string | undefined): string =>
  key ? valueKey(fields[key], item[key]) : ""

function entryOf(fields: Fields, item: Item, { start, end }: RoadmapDates): RoadmapEntry {
  const s = readDay(fields, item, start)
  const e = readDay(fields, item, end)
  const from = validDay(s) ? s : validDay(e) ? e : ""
  const to = validDay(e) && e >= from ? e : from
  return from ? { item, start: from, end: to } : { item }
}

export function summarizeRoadmap(
  items: Item[],
  fields: Fields,
  dates: RoadmapDates,
): RoadmapSummary {
  const entries = items.map((item) => entryOf(fields, item, dates))
  const first = entries.flatMap((e) => e.start ?? []).sort()[0]
  const last = entries
    .flatMap((e) => e.end ?? [])
    .sort()
    .at(-1)
  const markers = dates.markers.flatMap((field) => {
    const on = new Map<string, Item[]>()
    for (const item of items) {
      const date = readDay(fields, item, field)
      if (validDay(date)) on.set(date, [...(on.get(date) ?? []), item])
    }
    return [...on]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => ({ field, date, items: list }))
  })
  return { ...(first ? { first, last: last as string } : {}), markers }
}

export function buildRoadmap(
  items: Item[],
  fields: Fields,
  state: ViewState,
  today: string,
  /** What a server said of the items it has not all sent. */
  served: { roadmap?: RoadmapSummary; groups?: Group[] | null } = {},
): Roadmap {
  const shown = roadmapDates(fields, state)
  const { start: startKey, end: endKey } = shown
  const byItem = new Map(items.map((item) => [item, entryOf(fields, item, shown)]))
  const summary = served.roadmap ?? summarizeRoadmap(items, fields, shown)
  const first = summary.first && summary.first < today ? summary.first : today
  const last = summary.last && summary.last > today ? summary.last : today
  const { period, tick, pad } = SCALES[state.zoom]
  const rangeStart = addDays(first, -pad)
  const rangeEnd = addDays(last, pad)
  const days = toDay(rangeEnd) - toDay(rangeStart) + 1
  const pct = (iso: string): number => ((toDay(iso) - toDay(rangeStart)) / days) * 100
  const scale = (unit: Unit): RoadmapTick[] =>
    unitDates(rangeStart, rangeEnd, unit).map((date) => ({ date, left: pct(date) }))

  const rowOf = (key: string, label: string, list: Item[]): RoadmapRow => ({
    key,
    label,
    entries: list.map((item) => byItem.get(item) as RoadmapEntry),
  })
  const rows = state.group
    ? (served.groups ?? groupItems(items, fields, state.group, { op: "count" })).map((g) =>
        rowOf(g.key, g.label, g.items),
      )
    : [rowOf("", "", items)]

  const markers = summary.markers
    .filter(({ date }) => date >= rangeStart && date <= rangeEnd)
    .map((marker) => ({ ...marker, left: pct(marker.date) }))

  return {
    startKey,
    endKey,
    rangeStart,
    rangeEnd,
    days,
    periods: scale(period),
    ticks: scale(tick),
    today: pct(today),
    markers,
    rows,
  }
}

/** A bar as a span on a track, in days. `end` is exclusive: a one-day bar is `end === start + 1`. */
export interface RoadmapSpanData {
  id: string
  track: string
  start: number
  end: number
}

export interface RoadmapScale {
  /** First and last day of the scale, `max` exclusive. */
  min: number
  max: number
  tracks: string[]
  spans: RoadmapSpanData[]
}

/** The roadmap in the units the roadmap primitive works with. */
export function roadmapScale(roadmap: Roadmap): RoadmapScale {
  return {
    min: toDay(roadmap.rangeStart),
    max: toDay(roadmap.rangeEnd) + 1,
    tracks: roadmap.rows.flatMap((r) => r.entries.map((e) => String(e.item.id))),
    spans: roadmap.rows.flatMap((row) =>
      row.entries.flatMap(({ item, start, end }) => {
        const id = String(item.id)
        return start ? [{ id, track: id, start: toDay(start), end: toDay(end as string) + 1 }] : []
      }),
    ),
  }
}

/** The item patch for a span that moved or was resized. Empty when the roadmap has no date field. */
export function spanPatch(
  roadmap: Pick<Roadmap, "startKey" | "endKey">,
  span: Pick<RoadmapSpanData, "start" | "end">,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (roadmap.startKey) patch[roadmap.startKey] = fromDay(span.start)
  if (roadmap.endKey) patch[roadmap.endKey] = fromDay(span.end - 1)
  return patch
}

/**
 * The patch for an item after its bar changed: the two dates, and the group field when the bar moved to
 * another track. A bar that is gone (deleted) unschedules the item.
 */
export function spanItemPatch(
  roadmap: Pick<Roadmap, "startKey" | "endKey">,
  fields: Fields,
  item: Item,
  span: Pick<RoadmapSpanData, "start" | "end" | "track"> | undefined,
  group: string | undefined,
): Record<string, unknown> {
  if (!span)
    return Object.fromEntries(
      [roadmap.startKey, roadmap.endKey].flatMap((key) => (key ? [[key, null]] : [])),
    )
  const patch = spanPatch(roadmap, span)
  if (group && span.track !== valueKey(fields[group], item[group]))
    patch[group] = span.track === "" ? null : span.track
  return patch
}
