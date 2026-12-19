/** Roadmap model (Q19): items as bars on a time scale. All dates are `YYYY-MM-DD`. */
import { groupItems } from "./engine.ts"
import type { Fields, Item } from "./fields.ts"
import { valueKey } from "./fields.ts"
import type { ViewState, Zoom } from "./state.ts"

const DAY = 86_400_000
const toDays = (iso: string): number => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY)
const fromDays = (days: number): string => new Date(days * DAY).toISOString().slice(0, 10)

export function addDays(iso: string, n: number): string {
  return fromDays(toDays(iso) + n)
}

const validDay = (s: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

export interface RoadmapBar {
  item: Item
  start: string
  end: string
  /** Percent of the time scale. */
  left: number
  width: number
}
export interface RoadmapRow {
  key: string
  label: string
  bars: RoadmapBar[]
}
export interface RoadmapTick {
  date: string
  left: number
}
export interface Roadmap {
  startKey: string | undefined
  endKey: string | undefined
  rangeStart: string
  rangeEnd: string
  ticks: RoadmapTick[]
  /** Percent position of today, or null when outside the range. */
  today: number | null
  rows: RoadmapRow[]
  unscheduled: Item[]
}

export function dateFieldKeys(fields: Fields): string[] {
  return Object.keys(fields).filter((k) => fields[k]?.type === "date")
}

function tickDates(from: string, to: string, zoom: Zoom): string[] {
  const out: string[] = []
  let d = new Date(`${from}T00:00:00Z`)
  const end = toDays(to)
  const step = (): void => {
    if (zoom === "day") d = new Date(d.getTime() + DAY)
    else if (zoom === "week") d = new Date(d.getTime() + 7 * DAY)
    else
      d = new Date(
        Date.UTC(
          d.getUTCFullYear(),
          d.getUTCMonth() + (zoom === "month" ? 1 : zoom === "quarter" ? 3 : 12),
          1,
        ),
      )
  }
  if (zoom === "week") d = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY)
  if (zoom === "month") d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
  if (zoom === "quarter")
    d = new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1))
  if (zoom === "year") d = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  while (Math.floor(d.getTime() / DAY) <= end) {
    out.push(d.toISOString().slice(0, 10))
    step()
  }
  return out
}

export function buildRoadmap(
  items: Item[],
  fields: Fields,
  state: ViewState,
  today: string,
): Roadmap {
  const dates = dateFieldKeys(fields)
  const startKey = state.start ?? dates[0]
  const endKey = state.end ?? dates[1] ?? startKey
  const read = (item: Item, key: string | undefined): string =>
    key ? valueKey(fields[key], item[key]) : ""
  const scheduled: { item: Item; start: string; end: string }[] = []
  const unscheduled: Item[] = []
  for (const item of items) {
    const s = read(item, startKey)
    const e = read(item, endKey)
    const start = validDay(s) ? s : validDay(e) ? e : ""
    const end = validDay(e) && e >= start ? e : start
    if (start) scheduled.push({ item, start, end })
    else unscheduled.push(item)
  }

  const minStart = scheduled.reduce(
    (m, s) => (s.start < m ? s.start : m),
    scheduled[0]?.start ?? today,
  )
  const maxEnd = scheduled.reduce((m, s) => (s.end > m ? s.end : m), scheduled[0]?.end ?? today)
  const pad = { day: 1, week: 7, month: 30, quarter: 90, year: 365 }[state.zoom]
  const rangeStart = addDays(minStart, -pad)
  const rangeEnd = addDays(maxEnd, pad)
  const span = toDays(rangeEnd) - toDays(rangeStart) + 1
  const pct = (iso: string): number => ((toDays(iso) - toDays(rangeStart)) / span) * 100

  const barOf = (s: { item: Item; start: string; end: string }): RoadmapBar => ({
    ...s,
    left: pct(s.start),
    width: ((toDays(s.end) - toDays(s.start) + 1) / span) * 100,
  })
  const byItem = new Map(scheduled.map((s) => [s.item, s]))
  const scheduledItems = scheduled.map((s) => s.item)
  const rows: RoadmapRow[] = state.group
    ? groupItems(scheduledItems, fields, state.group, { op: "count" }).map((g) => ({
        key: g.key,
        label: g.label,
        bars: g.items.map((i) =>
          barOf(byItem.get(i) as { item: Item; start: string; end: string }),
        ),
      }))
    : [{ key: "", label: "", bars: scheduled.map(barOf) }]

  const inRange = today >= rangeStart && today <= rangeEnd
  return {
    startKey,
    endKey,
    rangeStart,
    rangeEnd,
    ticks: tickDates(rangeStart, rangeEnd, state.zoom).map((date) => ({ date, left: pct(date) })),
    today: inRange ? pct(today) : null,
    rows,
    unscheduled,
  }
}

export type RoadmapDrag = "move" | "start" | "end"

/** The patch after dragging a bar (`move`) or one of its ends by `days`. */
export function roadmapPatch(
  roadmap: Roadmap,
  bar: Pick<RoadmapBar, "start" | "end">,
  drag: RoadmapDrag,
  days: number,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  const start = drag === "end" ? bar.start : addDays(bar.start, days)
  const end = drag === "start" ? bar.end : addDays(bar.end, days)
  if (drag === "move" || drag === "start") if (roadmap.startKey) patch[roadmap.startKey] = start
  if (drag === "move" || drag === "end") if (roadmap.endKey) patch[roadmap.endKey] = end
  if (drag === "start" && end < start && roadmap.startKey) patch[roadmap.startKey] = end
  if (drag === "end" && end < start && roadmap.endKey) patch[roadmap.endKey] = start
  return patch
}
