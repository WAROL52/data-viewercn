/** View state and its URL form (decisions Q6, Q13, Q15-Q18, Q22). */
import type { Fields } from "./fields"

/** Bump when an existing key changes meaning. Links with a newer `v` are ignored. */
export const URL_SCHEMA_VERSION = 2

export const LAYOUTS = ["table", "board", "roadmap", "chart", "dashboard"] as const
export type Layout = (typeof LAYOUTS)[number]
export const AGG_OPS = ["count", "sum", "avg", "min", "max"] as const
export type AggOp = (typeof AGG_OPS)[number]
export const ZOOMS = ["day", "week", "month", "quarter", "year"] as const
export type Zoom = (typeof ZOOMS)[number]
export const CHART_TYPES = [
  "bar",
  "stacked-bar",
  "column",
  "stacked-column",
  "line",
  "area",
  "pie",
  "heatmap",
  "treemap",
  "sunburst",
  "sankey",
  "calendar",
  "radar",
  "gauge",
  "burnup",
] as const
export type ChartType = (typeof CHART_TYPES)[number]
export const CHART_FLAGS = [
  "values",
  "legend",
  "legendValues",
  "percent",
  "points",
  "donut",
  "percentLabels",
  "dataTable",
  "average",
  "zoom",
  "stack",
  "centerTotal",
  "drill",
  "rotate",
  "vertical",
  "gradient",
  "alignLeft",
  "draggable",
  "monday",
  "circle",
  "filled",
  "ownScale",
  "needle",
  "zones",
  "byCategory",
  // Style: how the marks look, whatever they show.
  "background",
  "pill",
  "segments",
  "smooth",
  "step",
  "endLabels",
  "inside",
  "outside",
  "faded",
  "warm",
  "green",
  "straight",
  "thick",
  "dots",
  "speed",
] as const
export type ChartFlag = (typeof CHART_FLAGS)[number]
/** Other ways of showing the same data; which of them a type has is in the chart model. */
export const CHART_VARIANTS = [
  "default",
  "polar",
  "waterfall",
  "pareto",
  "cumulative",
  "multiples",
  "bump",
  "stream",
  "rose",
  "half",
  "funnel",
  "waffle",
  "bubbles",
  "totals",
  "tree",
  "radialTree",
  "chord",
  "months",
  "ring",
  "rings",
  "bullet",
] as const
export type ChartVariant = (typeof CHART_VARIANTS)[number]
/** How far back a burn-up goes from today. */
export const CHART_PERIODS = ["2w", "1m", "3m", "max"] as const
export type ChartPeriod = (typeof CHART_PERIODS)[number]
export const CHART_STATS = [
  "total",
  "count",
  "average",
  "median",
  "min",
  "max",
  "topShare",
] as const
export type ChartStat = (typeof CHART_STATS)[number]

export interface Aggregate {
  op: AggOp
  field?: string
}
export interface SortRule {
  field: string
  dir: "asc" | "desc"
}
export interface ChartConfig {
  type: ChartType
  x: string
  group?: string
  /** A third level, under the grouping: sunburst and sankey. */
  third?: string
  /** Another way of showing the same data; one it doesn't have is left aside. */
  variant?: ChartVariant
  /** What dates are gathered by; by month when left out. */
  bucket?: Zoom
  /** The date an item is closed, for a burn-up; `""` for none. */
  done?: string
  /** Left out for everything. */
  period?: ChartPeriod
  /** Where a gauge ends; left out, a round number above its value. */
  target?: number
  y: Aggregate
  flags: ChartFlag[]
  stats: ChartStat[]
  sort: "none" | "asc" | "desc"
  maxSlices?: number
}

/** The separators of the table: between its rows, between its columns, or both. */
export const TABLE_LINES = ["rows", "columns", "cells"] as const
export type TableLines = (typeof TABLE_LINES)[number]

export interface ViewState {
  layout: Layout
  q: string
  sort: SortRule[]
  group?: string
  /** The keys of the groups that are closed. */
  closed?: string[]
  columns?: string
  /** How many cards each column of the board should hold at most, by column key. */
  limits?: Record<string, number>
  /** The keys of the board's columns in the order to show them; those left out come after. */
  columnOrder?: string[]
  /** The keys of the board's columns that are not shown. */
  hidden?: string[]
  /** The fields on the board's cards. */
  cardFields?: string[]
  slice?: string
  sliceValue?: string
  aggregate: Aggregate
  fields?: string[]
  zoom: Zoom
  /** Left out for the default, between rows. */
  lines?: TableLines
  /** The date fields of the roadmap's bars; `""` for a bar that goes without that date. */
  start?: string
  end?: string
  /** The date fields whose days mark the roadmap. */
  markers?: string[]
  /** The roadmap's titles are shown whole. */
  fullTitles?: boolean
  /** The roadmap's items show their dates. */
  showDates?: boolean
  chart?: Partial<ChartConfig>
  item?: string
  view?: string
}

export function defaultState(): ViewState {
  return { layout: "table", q: "", sort: [], aggregate: { op: "count" }, zoom: "month" }
}

/** The chart configuration with every gap filled from the fields. */
export function resolveChart(chart: Partial<ChartConfig> | undefined, fields: Fields): ChartConfig {
  const keys = Object.keys(fields)
  const type = chart?.type ?? "column"
  const selects = keys.filter((k) => fields[k]?.type === "select")
  let x = chart?.x ?? selects[0] ?? keys[0] ?? ""
  const dates = keys.filter((k) => fields[k]?.type === "date")
  // A calendar has days along it, a burn-up goes through time.
  if ((type === "calendar" || type === "burnup") && fields[x]?.type !== "date") x = dates[0] ?? x
  // Items are closed at another date than the one they start at.
  const done = type === "burnup" ? (chart?.done ?? dates.find((k) => k !== x) ?? "") : undefined
  // A flow goes from one field to another.
  const group = chart?.group || (type === "sankey" ? selects.find((k) => k !== x) : undefined)
  return {
    type,
    x,
    ...(group ? { group } : {}),
    ...(chart?.third ? { third: chart.third } : {}),
    ...(chart?.target ? { target: chart.target } : {}),
    ...(chart?.variant ? { variant: chart.variant } : {}),
    ...(chart?.bucket ? { bucket: chart.bucket } : {}),
    ...(done === undefined ? {} : { done }),
    ...(chart?.period ? { period: chart.period } : {}),
    y: chart?.y ?? { op: "count" },
    // Several series are told apart by the legend.
    flags:
      chart?.flags ??
      (type === "burnup" ? ["legend"] : chart?.group ? ["values", "legend"] : ["values"]),
    stats: chart?.stats ?? [],
    sort: chart?.sort ?? "none",
    ...(chart?.maxSlices ? { maxSlices: chart.maxSlices } : {}),
  }
}

export type ParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>
  | { get(key: string): string | null }

const LIST_KEYS = ["sort", "cflags", "cstats", "fields"]

function reader(input: ParamsInput): (key: string) => string | undefined {
  if (input instanceof URLSearchParams) {
    return (key) => {
      const all = input.getAll(key)
      if (all.length === 0) return undefined
      return LIST_KEYS.includes(key) ? all.join(",") : all[0]
    }
  }
  if (typeof (input as { get?: unknown }).get === "function") {
    const source = input as { get(key: string): string | null }
    return (key) => source.get(key) ?? undefined
  }
  const record = input as Record<string, string | string[] | undefined>
  return (key) => {
    const value = record[key]
    return Array.isArray(value) ? (LIST_KEYS.includes(key) ? value.join(",") : value[0]) : value
  }
}

// A group key may hold a comma, or be empty (the items without a value): both survive the list.
const groupParam = (key: string): string => key.replaceAll("%", "%25").replaceAll(",", "%2C") || "%"
const groupKey = (param: string): string =>
  param === "%" ? "" : param.replaceAll("%2C", ",").replaceAll("%25", "%")

/** The limit of a board column, which is named after a value of the data. */
export const limitOf = (state: Pick<ViewState, "limits">, column: string): number | undefined =>
  state.limits && Object.hasOwn(state.limits, column) ? state.limits[column] : undefined

const list = (s: string | undefined): string[] => (s ? s.split(",").filter(Boolean) : [])
const oneOf = <T extends string>(all: readonly T[], s: string | undefined): T | undefined =>
  all.find((a) => a === s)

function parseAggregate(s: string | undefined, fields: Fields): Aggregate | undefined {
  const [op, field] = (s ?? "").split(":")
  const known = oneOf(AGG_OPS, op)
  if (!known) return undefined
  if (known === "count") return { op: "count" }
  return field && Object.hasOwn(fields, field) ? { op: known, field } : undefined
}

const known = (key: string | undefined, fields: Fields): string | undefined =>
  key && Object.hasOwn(fields, key) ? key : undefined

/** Reads a view state from URL params. Anything unknown or invalid falls back to the default. */
export function parseState(input: ParamsInput, fields: Fields): ViewState {
  const get = reader(input)
  const state = defaultState()
  const version = get("v")
  if (version !== undefined && Number(version) > URL_SCHEMA_VERSION) return state

  state.layout = oneOf(LAYOUTS, get("layout")) ?? "table"
  state.q = get("q") ?? ""
  for (const part of list(get("sort"))) {
    const [key, dir] = part.split(":")
    if (known(key, fields))
      state.sort.push({ field: key as string, dir: dir === "desc" ? "desc" : "asc" })
  }
  const group = known(get("group"), fields)
  if (group) state.group = group
  const closed = list(get("closed")).map(groupKey)
  if (group && closed.length) state.closed = closed
  const columns = known(get("columns"), fields)
  if (columns) state.columns = columns
  const limits = list(get("limits")).flatMap((entry) => {
    const at = entry.lastIndexOf(":")
    const limit = Number(entry.slice(at + 1))
    return at > 0 && Number.isInteger(limit) && limit > 0
      ? [[groupKey(entry.slice(0, at)), limit] as const]
      : []
  })
  if (limits.length) state.limits = Object.fromEntries(limits)
  const columnOrder = list(get("order")).map(groupKey)
  if (columnOrder.length) state.columnOrder = columnOrder
  const hidden = list(get("hidden")).map(groupKey)
  if (hidden.length) state.hidden = hidden
  const cardFields = list(get("card")).filter((k) => Object.hasOwn(fields, k))
  if (cardFields.length) state.cardFields = cardFields
  const slice = known(get("slice"), fields)
  if (slice) {
    state.slice = slice
    const value = get("sliceValue")
    if (value !== undefined) state.sliceValue = value
  }
  state.aggregate = parseAggregate(get("agg"), fields) ?? { op: "count" }
  const shown = list(get("fields")).filter((k) => Object.hasOwn(fields, k))
  if (shown.length) state.fields = shown
  state.zoom = oneOf(ZOOMS, get("zoom")) ?? "month"
  const lines = oneOf(TABLE_LINES, get("lines"))
  if (lines && lines !== "rows") state.lines = lines
  const markers = list(get("markers")).filter((k) => Object.hasOwn(fields, k))
  if (markers.length) state.markers = markers
  // A dash is a date the view goes without.
  const start = get("start") === "-" ? "" : known(get("start"), fields)
  if (start !== undefined) state.start = start
  const end = get("end") === "-" ? "" : known(get("end"), fields)
  if (end !== undefined) state.end = end
  if (get("titles") === "full") state.fullTitles = true
  if (get("dates") === "1") state.showDates = true

  const chart: Partial<ChartConfig> = {}
  const type = oneOf(CHART_TYPES, get("chart"))
  if (type) chart.type = type
  const x = known(get("x"), fields)
  if (x) chart.x = x
  const cgroup = known(get("cgroup"), fields)
  if (cgroup) chart.group = cgroup
  const third = known(get("cthird"), fields)
  if (third) chart.third = third
  const variant = oneOf(CHART_VARIANTS, get("cvar"))
  if (variant && variant !== "default") chart.variant = variant
  const target = Number(get("ctarget"))
  if (Number.isFinite(target) && target > 0) chart.target = target
  const y = parseAggregate(get("y"), fields)
  if (y) chart.y = y
  const bucket = oneOf(ZOOMS, get("cbucket"))
  if (bucket) chart.bucket = bucket
  const done = get("cdone") === "-" ? "" : known(get("cdone"), fields)
  if (done !== undefined) chart.done = done
  const period = oneOf(CHART_PERIODS, get("cperiod"))
  if (period && period !== "max") chart.period = period
  const flags = list(get("cflags")).filter((f): f is ChartFlag => CHART_FLAGS.some((c) => c === f))
  if (get("cflags") !== undefined) chart.flags = flags
  const stats = list(get("cstats")).filter((f): f is ChartStat => CHART_STATS.some((c) => c === f))
  if (stats.length) chart.stats = stats
  const csort = oneOf(["asc", "desc"] as const, get("csort"))
  if (csort) chart.sort = csort
  const max = Number(get("cmax"))
  if (Number.isInteger(max) && max > 0) chart.maxSlices = max
  if (Object.keys(chart).length) state.chart = chart

  const item = get("item")
  if (item) state.item = item
  const view = get("view")
  if (view) state.view = view
  return state
}

const aggText = (a: Aggregate): string => (a.field ? `${a.op}:${a.field}` : a.op)

/** The URL params of a state. Defaults are left out, so a default view has an empty URL. */
export function serializeState(state: ViewState): URLSearchParams {
  const p = new URLSearchParams()
  const set = (key: string, value: string | undefined): void => {
    if (value) p.set(key, value)
  }
  if (state.layout !== "table") p.set("layout", state.layout)
  set("q", state.q)
  set("sort", state.sort.map((s) => `${s.field}:${s.dir}`).join(","))
  set("group", state.group)
  set("closed", state.closed?.map(groupParam).join(","))
  set("columns", state.columns)
  set(
    "limits",
    Object.entries(state.limits ?? {})
      .map(([key, limit]) => `${groupParam(key)}:${limit}`)
      .join(","),
  )
  set("order", state.columnOrder?.map(groupParam).join(","))
  set("hidden", state.hidden?.map(groupParam).join(","))
  set("card", state.cardFields?.join(","))
  set("slice", state.slice)
  // An empty value is a value: the items without one.
  if (state.slice && state.sliceValue !== undefined) p.set("sliceValue", state.sliceValue)
  if (state.aggregate.op !== "count") p.set("agg", aggText(state.aggregate))
  set("fields", state.fields?.join(","))
  if (state.zoom !== "month") p.set("zoom", state.zoom)
  set("lines", state.lines)
  set("markers", state.markers?.join(","))
  set("start", state.start === "" ? "-" : state.start)
  set("end", state.end === "" ? "-" : state.end)
  if (state.fullTitles) p.set("titles", "full")
  if (state.showDates) p.set("dates", "1")
  const c = state.chart
  if (c) {
    set("chart", c.type)
    set("x", c.x)
    set("cgroup", c.group)
    set("cthird", c.third)
    set("cvar", c.variant)
    set("cbucket", c.bucket)
    set("cdone", c.done === "" ? "-" : c.done)
    set("cperiod", c.period)
    if (c.target) p.set("ctarget", String(c.target))
    if (c.y) set("y", aggText(c.y))
    if (c.flags) p.set("cflags", c.flags.join(","))
    set("cstats", c.stats?.join(","))
    if (c.sort && c.sort !== "none") p.set("csort", c.sort)
    if (c.maxSlices) p.set("cmax", String(c.maxSlices))
  }
  set("item", state.item)
  set("view", state.view)
  return p
}

/** Every URL key this schema owns. Adapters leave other keys of the URL alone. */
export const STATE_KEYS = [
  "v",
  "layout",
  "q",
  "sort",
  "group",
  "closed",
  "columns",
  "limits",
  "order",
  "hidden",
  "card",
  "slice",
  "sliceValue",
  "agg",
  "fields",
  "zoom",
  "lines",
  "markers",
  "start",
  "end",
  "titles",
  "dates",
  "chart",
  "x",
  "cgroup",
  "cthird",
  "cvar",
  "cbucket",
  "cdone",
  "cperiod",
  "ctarget",
  "y",
  "cflags",
  "cstats",
  "csort",
  "cmax",
  "item",
  "view",
] as const
