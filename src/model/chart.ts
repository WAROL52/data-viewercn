/** The chart model (Q5, Q22): what to draw, independent of any rendering library. */
import { aggregate, orderedKeys } from "./engine.ts"
import {
  type DateUnit,
  dateBucket,
  type Fields,
  fieldLabel,
  formatBucket,
  type Item,
  optionLabel,
  valueKey,
} from "./fields.ts"
import type { ChartConfig, ChartFlag, ChartStat, ChartVariant } from "./state.ts"

// A palette validated for colour blindness in both themes, in the order that keeps neighbours apart.
export const CHART_COLORS = [
  "var(--chart-1, light-dark(#257de0, #338ced))",
  "var(--chart-2, light-dark(#f47230, #e76624))",
  "var(--chart-3, light-dark(#00b894, #00a888))",
  "var(--chart-4, light-dark(#f2a600, #d28e05))",
  "var(--chart-5, light-dark(#ee7fac, #e24d8b))",
  "var(--chart-6, light-dark(#008a17, #0aac23))",
  "var(--chart-7, light-dark(#6a4ce2, #9887ef))",
  "var(--chart-8, light-dark(#ec4647, #eb6263))",
]

export interface ChartSeries {
  key: string
  label: string
  color: string
  values: number[]
}
export interface ChartSlice {
  key: string
  label: string
  color: string
  value: number
  percent: number
}
export interface ChartModel {
  config: ChartConfig
  categories: { key: string; label: string; color: string }[]
  series: ChartSeries[]
  /** Pie slices, with the smallest merged into "Other" when `maxSlices` is set. */
  slices: ChartSlice[]
  stats: { id: ChartStat; value: number }[]
  /** Sum of every drawn value, and the largest drawn value (stack total when stacked). */
  total: number
  max: number
  /** The levels of a sunburst or a sankey, and what goes along each way down them. */
  levels: { field: string; label: string; nodes: { key: string; label: string; color: string }[] }[]
  paths: { keys: string[]; value: number }[]
  /** Where a gauge ends. */
  target: number
}

/** The options a type of chart has (Q22): the panel shows no other. */
export function chartOptions(type: ChartConfig["type"]): {
  group: boolean
  third?: boolean
  target?: boolean
  sort: boolean
  maxSlices: boolean
  flags: ChartFlag[]
  /** How the marks may look. */
  styles: ChartFlag[]
} {
  const marks: ChartFlag[] = ["background", "pill", "gradient", "segments"]
  const lines: ChartFlag[] = ["background", "gradient", "segments", "smooth", "step"]
  // Two series of its own: what is done, and what is left.
  if (type === "burnup")
    return {
      group: false,
      sort: false,
      maxSlices: false,
      flags: ["zoom", "legend", "dataTable"],
      styles: lines,
    }
  if (type === "sunburst")
    return {
      group: true,
      third: true,
      sort: true,
      maxSlices: false,
      flags: ["values", "donut", "centerTotal", "rotate", "drill", "dataTable"],
      styles: [...marks, "faded", "outside"],
    }
  if (type === "sankey")
    return {
      group: true,
      third: true,
      sort: true,
      maxSlices: false,
      flags: ["values", "vertical", "alignLeft", "draggable", "dataTable"],
      styles: [...marks, "straight", "thick"],
    }
  if (type === "calendar")
    return {
      group: false,
      sort: false,
      maxSlices: false,
      flags: ["values", "vertical", "monday", "dataTable"],
      // The colour of a day is its value: no gradient over it.
      styles: ["background", "pill", "segments", "green"],
    }
  if (type === "radar")
    return {
      group: true,
      sort: true,
      maxSlices: false,
      flags: ["values", "filled", "circle", "ownScale", "legend", "legendValues", "dataTable"],
      styles: ["background", "gradient", "segments", "dots"],
    }
  if (type === "gauge")
    return {
      group: false,
      target: true,
      sort: false,
      maxSlices: false,
      flags: ["values", "needle", "zones", "byCategory", "dataTable"],
      styles: [...marks, "speed"],
    }
  if (type === "pie")
    return {
      group: false,
      sort: false,
      maxSlices: true,
      flags: ["donut", "centerTotal", "percentLabels", "legend", "legendValues", "dataTable"],
      styles: [...marks, "inside"],
    }
  // Cells and tiles name themselves: no legend, no axis of values.
  if (type === "heatmap" || type === "treemap") {
    const tiles = type === "treemap"
    return {
      group: true,
      sort: true,
      maxSlices: false,
      flags: ["values", "dataTable"],
      styles: tiles ? [...marks, "faded"] : ["background", "pill", "segments", "warm"],
    }
  }
  const own: ChartFlag[] = isStacked(type)
    ? ["percent"]
    : type === "line"
      ? ["points"]
      : type === "area"
        ? ["stack"]
        : []
  return {
    group: true,
    sort: true,
    maxSlices: false,
    flags: ["values", ...own, "average", "zoom", "legend", "legendValues", "dataTable"],
    styles: type === "line" ? [...lines, "endLabels"] : type === "area" ? lines : marks,
  }
}

/** The variants a type offers, the usual way first. */
export function chartVariants({ type, group, flags }: ChartConfig): ChartVariant[] {
  // Some need several series, others a single one.
  const several = (...v: ChartVariant[]): ChartVariant[] => (group ? v : [])
  switch (type) {
    case "column":
    case "bar": {
      const single: ChartVariant[] = group ? [] : ["waterfall", "pareto"]
      return ["default", "polar", "cumulative", ...single, ...several("multiples")]
    }
    case "stacked-column":
    case "stacked-bar":
      return ["default", "polar", "cumulative", ...several("multiples")]
    case "line":
      return ["default", "cumulative", ...several("multiples", "bump")]
    case "area":
      return ["default", "cumulative", ...several("multiples", "stream")]
    case "burnup":
      return ["default"]
    case "pie":
      return ["default", "rose", "half", "funnel", "waffle"]
    case "heatmap":
      return ["default", "bubbles", "totals"]
    case "treemap":
    case "sunburst":
      return ["default", "tree", "radialTree"]
    case "sankey":
      return ["default", "chord"]
    case "calendar":
      return ["default", "bubbles", "months"]
    case "radar":
      return ["default", ...several("multiples")]
    default: {
      const rings: ChartVariant[] = flags.includes("byCategory") ? ["rings"] : []
      return ["default", "half", "ring", "bullet", ...rings]
    }
  }
}

/** The look asked for, if the type has it. */
export function variantOf(config: ChartConfig): ChartVariant {
  const asked = config.variant ?? "default"
  return chartVariants(config).includes(asked) ? asked : "default"
}

export const OTHER_KEY = "__other__"
/** The one mark of a gauge of everything. */
export const TOTAL_KEY = "__total__"
export const isStacked = (type: ChartConfig["type"]): boolean =>
  type === "stacked-bar" || type === "stacked-column" || type === "burnup"

/** Dates are gathered in buckets of the unit asked for. */
const bucketKey = (fields: Fields, key: string, item: Item, unit: DateUnit): string => {
  const k = valueKey(fields[key], item[key])
  return fields[key]?.type === "date" ? dateBucket(k, unit) : k
}

/** How a key of a field reads: a date bucket in the reader's language, else the option's label. */
const labelOf = (fields: Fields, key: string, value: string, locale: string): string => {
  if (value === "") return ""
  return fields[key]?.type === "date"
    ? formatBucket(value, locale)
    : optionLabel(fields[key], value)
}

/** A round number at or above a value: where an axis would end. */
function roundUp(value: number): number {
  if (value <= 0) return 100
  const unit = 10 ** Math.floor(Math.log10(value))
  return [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= value) as number
}

/** The levels of a hierarchy, and the value of each way down them. */
function hierarchy(
  items: Item[],
  fields: Fields,
  config: ChartConfig,
  unit: DateUnit,
  locale: string,
): Pick<ChartModel, "levels" | "paths"> {
  const names = [config.x, config.group, config.third].filter((f): f is string => Boolean(f))
  const ways = new Map<string, { keys: string[]; items: Item[] }>()
  for (const item of items) {
    const keys = names.map((f) => bucketKey(fields, f, item, unit))
    const id = JSON.stringify(keys)
    const way = ways.get(id) ?? { keys, items: [] }
    way.items.push(item)
    ways.set(id, way)
  }
  const levels = names.map((field, depth) => {
    const present = new Set([...ways.values()].map((w) => w.keys[depth] as string))
    return {
      field,
      label: fieldLabel(field, fields[field]),
      nodes: orderedKeys(fields, field, present).map((key, i) => ({
        key,
        label: labelOf(fields, field, key, locale),
        color: colorOf(fields, field, key, i),
      })),
    }
  })
  const paths = [...ways.values()].map((w) => ({
    keys: w.keys,
    value: numeric(aggregate(w.items, config.y, fields)),
  }))
  return { levels, paths }
}

/** For what is no category of its own: items without a value, and the rest merged together. */
export const NEUTRAL = "var(--chart-neutral, light-dark(#898781, #8f8d87))"

function colorOf(fields: Fields, key: string, value: string, index: number): string {
  if (value === "") return NEUTRAL
  const option = fields[key]?.options?.find((o) => o.value === value)
  return option?.color ?? (CHART_COLORS[index % CHART_COLORS.length] as string)
}

const numeric = (v: number | string | null): number => (typeof v === "number" ? v : 0)

/** How far back a period goes from a day. */
function back(today: string, period: "2w" | "1m" | "3m"): string {
  const d = new Date(`${today}T00:00:00Z`)
  if (period === "2w") d.setUTCDate(d.getUTCDate() - 13)
  else d.setUTCMonth(d.getUTCMonth() - (period === "1m" ? 1 : 3))
  return d.toISOString().slice(0, 10)
}

const DAY = 86_400_000
const UNITS: DateUnit[] = ["day", "week", "month", "quarter", "year"]
/** More than this many buckets can't be told apart. */
const BUCKETS = 400

/** The buckets from a day to another, each with its last day. */
function timeline(from: string, to: string, unit: DateUnit): [string, string][] {
  const last = new Map<string, string>()
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY) {
    const day = new Date(at).toISOString().slice(0, 10)
    last.set(dateBucket(day, unit), day)
  }
  return [...last]
}

/** Days for a month, weeks for half a year, months for three years, then quarters. */
function unitFor(from: string, to: string): DateUnit {
  const days = (Date.parse(to) - Date.parse(from)) / DAY
  if (days <= 31) return "day"
  if (days <= 190) return "week"
  return days <= 1100 ? "month" : "quarter"
}

/**
 * What is done and what is left, over time. Nothing keeps the past of an item: it is told by two
 * dates, the one it starts at and the one it is closed at.
 */
function burnup(
  all: Item[],
  fields: Fields,
  config: ChartConfig,
  { locale, today }: Required<ChartContext>,
): ChartModel {
  const dayOf = (item: Item, key: string | undefined): string =>
    key && fields[key]?.type === "date" ? valueKey(fields[key], item[key]) : ""
  const dated = all
    .map((item) => ({ item, start: dayOf(item, config.x), done: dayOf(item, config.done) }))
    .filter(({ start, done }) => start || done)
  const first = dated
    .flatMap(({ start, done }) => [start, done])
    .filter(Boolean)
    .sort()[0]
  const from = config.period && config.period !== "max" ? back(today, config.period) : (first ?? "")
  let spans: [string, string][] = []
  if (first && first <= today) {
    let unit = config.bucket ?? unitFor(from, today)
    spans = timeline(from, today, unit)
    while (spans.length > BUCKETS) {
      unit = UNITS[UNITS.indexOf(unit) + 1] as DateUnit
      spans = timeline(from, today, unit)
    }
  }
  const weigh = (items: Item[]): number => numeric(aggregate(items, config.y, fields))
  const series = (["done", "open"] as const).map((key) => ({
    key,
    label: "",
    color: CHART_COLORS[key === "done" ? 6 : 5] as string,
    values: spans.map(([, day]) =>
      weigh(
        dated
          .filter(({ start, done }) => {
            const closed = done !== "" && done <= day
            return key === "done" ? closed : !closed && start !== "" && start <= day
          })
          .map((d) => d.item),
      ),
    ),
  }))
  const totals = spans.map((_, i) => series.reduce((sum, s) => sum + (s.values[i] as number), 0))
  const total = totals.at(-1) ?? 0
  const max = Math.max(0, ...totals)
  return {
    config,
    categories: spans.map(([key]) => ({
      key,
      label: formatBucket(key, locale),
      color: CHART_COLORS[0] as string,
    })),
    series,
    // Time is not shared out: no slices, and no statistics over the days.
    slices: [],
    stats: [],
    total,
    max,
    levels: [],
    paths: [],
    target: config.target ?? roundUp(max),
  }
}

/** What the model can't know by itself: how the reader writes dates, and what day it is. */
export interface ChartContext {
  locale?: string
  today?: string
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2
}

export function buildChartModel(
  all: Item[],
  fields: Fields,
  asked: ChartConfig,
  { locale = "en", today = new Date().toISOString().slice(0, 10) }: ChartContext = {},
): ChartModel {
  if (asked.type === "burnup") return burnup(all, fields, asked, { locale, today })
  const variant = variantOf(asked)
  // A grouping left over from another type would cut what this one draws into pieces.
  const kept: ChartConfig = chartOptions(asked.type).group ? asked : { ...asked, group: undefined }
  // A Pareto chart goes from the largest down.
  const config: ChartConfig = variant === "pareto" ? { ...kept, sort: "desc" } : kept
  const days = config.type === "calendar"
  // A calendar has a place for each day.
  const unit: DateUnit = days ? "day" : (config.bucket ?? "month")
  // A day is needed to have a place in a calendar.
  const items = days
    ? all.filter(
        (i) => fields[config.x]?.type === "date" && valueKey(fields[config.x], i[config.x]),
      )
    : all
  const whole = config.type === "gauge" && !config.flags.includes("byCategory")
  const cells = new Map<string, Item[]>()
  const xKeys = new Set<string>()
  const gKeys = new Set<string>()
  for (const item of items) {
    const x = whole ? TOTAL_KEY : bucketKey(fields, config.x, item, unit)
    const g = config.group ? bucketKey(fields, config.group, item, unit) : ""
    xKeys.add(x)
    gKeys.add(g)
    cells.set(`${x}\u0000${g}`, [...(cells.get(`${x}\u0000${g}`) ?? []), item])
  }
  let xs = whole ? [...xKeys] : orderedKeys(fields, config.x, xKeys)
  const gs = config.group ? orderedKeys(fields, config.group, gKeys) : [""]
  const value = (x: string, g: string): number =>
    numeric(aggregate(cells.get(`${x}\u0000${g}`) ?? [], config.y, fields))
  const totalOf = (x: string): number => gs.reduce((sum, g) => sum + value(x, g), 0)

  if (config.sort !== "none" && chartOptions(config.type).sort) {
    const dir = config.sort === "asc" ? 1 : -1
    xs = xs.slice().sort((a, b) => dir * (totalOf(a) - totalOf(b)))
  }
  const stacked = isStacked(config.type)
  const cumulative = variant === "cumulative"
  // Shares of each stack don't add up along the way.
  const percent = stacked && config.flags.includes("percent") && !cumulative
  const series: ChartSeries[] = gs.map((g, i) => ({
    key: g,
    label: config.group ? labelOf(fields, config.group, g, locale) : config.y.op,
    color: config.group ? colorOf(fields, config.group, g, i) : (CHART_COLORS[0] as string),
    values: xs.map((x) => {
      const v = value(x, g)
      const sum = totalOf(x)
      return percent && sum > 0 ? (v / sum) * 100 : v
    }),
  }))
  // Running totals: each category holds those before it.
  if (cumulative)
    for (const s of series)
      s.values = s.values.map((_, i) => s.values.slice(0, i + 1).reduce((a, b) => a + b, 0))
  const totals = xs.map(totalOf)
  const total = totals.reduce((a, b) => a + b, 0)

  let slices: ChartSlice[] = xs.map((x, i) => ({
    key: x,
    label: labelOf(fields, config.x, x, locale),
    color: colorOf(fields, config.x, x, i),
    value: totals[i] as number,
    percent: total > 0 ? ((totals[i] as number) / total) * 100 : 0,
  }))
  slices = slices.slice().sort((a, b) => b.value - a.value)
  if (config.maxSlices && slices.length > config.maxSlices) {
    const rest = slices.slice(config.maxSlices)
    const restValue = rest.reduce((s, r) => s + r.value, 0)
    slices = [
      ...slices.slice(0, config.maxSlices),
      {
        key: OTHER_KEY,
        label: "",
        color: NEUTRAL,
        value: restValue,
        percent: total > 0 ? (restValue / total) * 100 : 0,
      },
    ]
  }

  const statValue = (id: ChartStat): number => {
    switch (id) {
      case "total":
        return total
      case "count":
        return items.length
      case "average":
        return totals.length ? total / totals.length : 0
      case "median":
        return median(totals)
      case "min":
        return totals.length ? Math.min(...totals) : 0
      case "max":
        return totals.length ? Math.max(...totals) : 0
      default:
        return total > 0 ? (Math.max(...totals) / total) * 100 : 0
    }
  }
  const tree = config.type === "sunburst" || config.type === "sankey"
  return {
    config,
    ...(tree ? hierarchy(items, fields, config, unit, locale) : { levels: [], paths: [] }),
    target: config.target ?? roundUp(Math.max(0, ...totals)),
    categories: xs.map((key, i) => ({
      key,
      color: colorOf(fields, config.x, key, i),
      label: key === TOTAL_KEY ? "" : labelOf(fields, config.x, key, locale),
    })),
    series,
    slices,
    stats: config.stats.map((id) => ({ id, value: statValue(id) })),
    total,
    max: Math.max(
      0,
      ...(stacked && !cumulative
        ? percent
          ? totals.map(() => 100)
          : totals
        : series.flatMap((s) => s.values)),
    ),
  }
}
