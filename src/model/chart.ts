/** The chart model (Q5, Q22): what to draw, independent of any rendering library. */
import { aggregate, orderedKeys } from "./engine.ts"
import { type Fields, type Item, optionLabel, valueKey } from "./fields.ts"
import type { ChartConfig, ChartFlag, ChartStat } from "./state.ts"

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
  categories: { key: string; label: string }[]
  series: ChartSeries[]
  /** Pie slices, with the smallest merged into "Other" when `maxSlices` is set. */
  slices: ChartSlice[]
  stats: { id: ChartStat; value: number }[]
  /** Sum of every drawn value, and the largest drawn value (stack total when stacked). */
  total: number
  max: number
}

/** How many steps a value axis aims for, at most. */
const STEPS = 7

/** The end of a value axis and where it is marked: round steps of 1, 2 or 5 times a power of ten. */
export function niceScale(max: number): { max: number; ticks: number[] } {
  if (max <= 0) return { max: 1, ticks: [0, 1] }
  const power = 10 ** Math.floor(Math.log10(max / STEPS))
  const step = power * ([1, 2, 5, 10].find((n) => n * power * STEPS >= max) as number)
  const count = Math.ceil(max / step - 1e-9)
  // Rounded, so that steps of fractions don't drift.
  const at = (n: number): number => Number((n * step).toPrecision(12))
  return { max: at(count), ticks: Array.from({ length: count + 1 }, (_, n) => at(n)) }
}

/** The options a type of chart has (Q22): the panel shows no other. */
export function chartOptions(type: ChartConfig["type"]): {
  group: boolean
  sort: boolean
  maxSlices: boolean
  flags: ChartFlag[]
} {
  if (type === "pie")
    return {
      group: false,
      sort: false,
      maxSlices: true,
      flags: ["donut", "percentLabels", "legend", "legendValues", "dataTable"],
    }
  const own: ChartFlag[] = isStacked(type) ? ["percent"] : type === "line" ? ["points"] : []
  return {
    group: true,
    sort: true,
    maxSlices: false,
    flags: ["values", ...own, "legend", "legendValues", "dataTable"],
  }
}

export const OTHER_KEY = "__other__"
export const isStacked = (type: ChartConfig["type"]): boolean =>
  type === "stacked-bar" || type === "stacked-column"

const bucketKey = (fields: Fields, key: string, item: Item): string => {
  const k = valueKey(fields[key], item[key])
  return fields[key]?.type === "date" ? k.slice(0, 7) : k
}

/** For what is no category of its own: items without a value, and the rest merged together. */
export const NEUTRAL = "var(--chart-neutral, light-dark(#898781, #8f8d87))"

function colorOf(fields: Fields, key: string, value: string, index: number): string {
  if (value === "") return NEUTRAL
  const option = fields[key]?.options?.find((o) => o.value === value)
  return option?.color ?? (CHART_COLORS[index % CHART_COLORS.length] as string)
}

const numeric = (v: number | string | null): number => (typeof v === "number" ? v : 0)

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2
}

export function buildChartModel(items: Item[], fields: Fields, config: ChartConfig): ChartModel {
  const cells = new Map<string, Item[]>()
  const xKeys = new Set<string>()
  const gKeys = new Set<string>()
  for (const item of items) {
    const x = bucketKey(fields, config.x, item)
    const g = config.group ? bucketKey(fields, config.group, item) : ""
    xKeys.add(x)
    gKeys.add(g)
    cells.set(`${x}\u0000${g}`, [...(cells.get(`${x}\u0000${g}`) ?? []), item])
  }
  let xs = orderedKeys(fields, config.x, xKeys)
  const gs = config.group ? orderedKeys(fields, config.group, gKeys) : [""]
  const value = (x: string, g: string): number =>
    numeric(aggregate(cells.get(`${x}\u0000${g}`) ?? [], config.y, fields))
  const totalOf = (x: string): number => gs.reduce((sum, g) => sum + value(x, g), 0)

  if (config.sort !== "none") {
    const dir = config.sort === "asc" ? 1 : -1
    xs = xs.slice().sort((a, b) => dir * (totalOf(a) - totalOf(b)))
  }
  const stacked = isStacked(config.type)
  const percent = stacked && config.flags.includes("percent")
  const series: ChartSeries[] = gs.map((g, i) => ({
    key: g,
    label: config.group ? (g === "" ? "" : optionLabel(fields[config.group], g)) : config.y.op,
    color: config.group ? colorOf(fields, config.group, g, i) : (CHART_COLORS[0] as string),
    values: xs.map((x) => {
      const v = value(x, g)
      const sum = totalOf(x)
      return percent && sum > 0 ? (v / sum) * 100 : v
    }),
  }))
  const totals = xs.map(totalOf)
  const total = totals.reduce((a, b) => a + b, 0)

  let slices: ChartSlice[] = xs.map((x, i) => ({
    key: x,
    label: x === "" ? "" : optionLabel(fields[config.x], x),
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
  return {
    config,
    categories: xs.map((key) => ({
      key,
      label:
        key === ""
          ? ""
          : fields[config.x]?.type === "date"
            ? key
            : optionLabel(fields[config.x], key),
    })),
    series,
    slices,
    stats: config.stats.map((id) => ({ id, value: statValue(id) })),
    total,
    max: Math.max(
      0,
      ...(stacked ? (percent ? totals.map(() => 100) : totals) : series.flatMap((s) => s.values)),
    ),
  }
}
