/** The chart model (Q5, Q22) as ECharts options (ADR 0010). Plain data: nothing here draws. */
import type { EChartsCoreOption } from "echarts/core"
import { type ChartModel, isStacked, OTHER_KEY } from "../model/chart.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"

/** Theme colours, as CSS variables: the drawing follows a change of theme by itself. */
const TEXT = "var(--foreground, CanvasText)"
const MUTED = "var(--muted-foreground, #6b6b6b)"
const LINE = "var(--border, #d4d4d4)"
const SURFACE = "var(--background, Canvas)"

const HEIGHT = 320
/** The widest a bar gets, and the rounding of its end. */
const BAR = 48
const ROUND = 4

export const nameOf = (t: Translator, label: string, key: string): string =>
  key === OTHER_KEY ? t("chart.other") : label || t("common.noValue")

/** What each mark stands for, in the order the drawing numbers them. */
export const markKeys = (model: ChartModel): string[] =>
  (model.config.type === "pie" ? model.slices : model.categories).map((m) => m.key)

const lies = (type: ChartModel["config"]["type"]): boolean =>
  type === "bar" || type === "stacked-bar"

/** Lying bars need room for each category, more when several bars share it. */
export function chartHeight(model: ChartModel): number {
  const { type } = model.config
  if (!lies(type)) return HEIGHT
  const each = Math.max(28, isStacked(type) ? 0 : model.series.length * 16)
  return Math.max(HEIGHT, model.categories.length * each)
}

export interface ChartOptionInput {
  model: ChartModel
  t: Translator
  locale: string
  width: number
  animate: boolean
  /** The page's font, which ECharts measures labels with. */
  font: string
}

export function chartOption(input: ChartOptionInput): EChartsCoreOption {
  const { model, t, locale, width, animate, font } = input
  const { type, flags, y } = model.config
  const fmt = (v: unknown): string => formatNumber(Number(v), locale)
  const values = flags.includes("values")
  const common = { animation: animate, textStyle: { fontFamily: font } }
  const tooltip = {
    confine: true,
    backgroundColor: "var(--popover, Canvas)",
    borderColor: LINE,
    textStyle: { color: "var(--popover-foreground, CanvasText)" },
  }
  const legend = (sums: Map<string, number>) => ({
    type: "scroll",
    bottom: 0,
    textStyle: { color: TEXT },
    ...(flags.includes("legendValues")
      ? { formatter: (name: string) => `${name}  ${fmt(sums.get(name))}` }
      : {}),
  })
  const listed = flags.includes("legend")

  if (type === "pie") {
    const names = model.slices.map((s) => nameOf(t, s.label, s.key))
    const percent = (i: number): string => `${fmt(model.slices[i]?.percent)}%`
    return {
      ...common,
      tooltip: {
        ...tooltip,
        trigger: "item",
        valueFormatter: (v: unknown, i: number) => `${fmt(v)} (${percent(i)})`,
      },
      ...(listed
        ? { legend: legend(new Map(model.slices.map((s, i) => [names[i] as string, s.value]))) }
        : {}),
      series: [
        {
          type: "pie",
          radius: [flags.includes("donut") ? "35%" : 0, "70%"],
          center: ["50%", listed ? "46%" : "50%"],
          stillShowZeroSum: false,
          itemStyle: { borderColor: SURFACE, borderWidth: 2 },
          label: {
            show: flags.includes("percentLabels"),
            color: TEXT,
            formatter: (p: { dataIndex: number }) => percent(p.dataIndex),
          },
          labelLine: { show: flags.includes("percentLabels") },
          data: model.slices.map((s, i) => ({
            name: names[i],
            value: s.value,
            itemStyle: { color: s.color },
            emphasis: { itemStyle: { color: s.color } },
          })),
        },
      ],
    }
  }

  const horizontal = lies(type)
  const stacked = isStacked(type)
  const lines = type === "line" || type === "area"
  const names = model.categories.map((c) => nameOf(t, c.label, c.key))
  // Standing labels that would touch are thinned out, and each is cut to its room.
  const band = Math.max(1, width - 60) / Math.max(1, names.length)
  const every = Math.max(1, Math.ceil(48 / band))
  const category = {
    type: "category",
    data: names,
    inverse: horizontal,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: MUTED } },
    axisLabel: {
      color: MUTED,
      overflow: "truncate",
      interval: horizontal ? 0 : every - 1,
      width: horizontal ? Math.min(160, width / 3) : band * every - 4,
    },
  }
  const value = {
    type: "value",
    ...(y.op === "count" ? { minInterval: 1 } : {}),
    ...(stacked && flags.includes("percent") ? { max: 100 } : {}),
    axisLabel: { color: MUTED, formatter: fmt },
    splitLine: { lineStyle: { color: LINE } },
  }
  const sums = model.series.map((s) => s.values.reduce((a, b) => a + b, 0))
  const several = model.series.length > 1
  const seriesNames = model.series.map((s) => nameOf(t, s.label, s.key))
  // One series is what the title says it is: it needs no legend.
  const keyed = listed && several
  const totals = model.categories.map((_, i) =>
    Number(model.series.reduce((a, s) => a + (s.values[i] as number), 0).toFixed(2)),
  )
  const end = horizontal ? [0, ROUND, ROUND, 0] : [ROUND, ROUND, 0, 0]
  const label = {
    show: values,
    position: horizontal ? "right" : "top",
    color: TEXT,
    formatter: (p: { value: number }) => fmt(p.value),
  }
  return {
    ...common,
    tooltip: {
      ...tooltip,
      trigger: "axis",
      axisPointer: { type: lines ? "line" : "shadow" },
      valueFormatter: fmt,
    },
    ...(keyed
      ? { legend: legend(new Map(seriesNames.map((name, i) => [name, sums[i] as number]))) }
      : {}),
    grid: {
      left: 8,
      right: 32,
      top: 24,
      bottom: keyed ? 32 : 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: horizontal ? value : category,
    yAxis: horizontal ? category : value,
    series: model.series.map((s, i) => {
      const colored = { itemStyle: { color: s.color }, emphasis: { itemStyle: { color: s.color } } }
      const shared = { name: seriesNames[i], data: s.values, ...colored }
      if (lines)
        return {
          ...shared,
          type: "line",
          symbol: "circle",
          symbolSize: 8,
          showSymbol: flags.includes("points"),
          lineStyle: { color: s.color, width: 2 },
          ...(type === "area" ? { areaStyle: { color: s.color, opacity: 0.18 } } : {}),
          label: { ...label, position: "top" },
        }
      const top = i === model.series.length - 1
      return {
        ...shared,
        type: "bar",
        barMaxWidth: BAR,
        ...(stacked ? { stack: "all" } : {}),
        itemStyle: {
          color: s.color,
          // The background parts the segments of a stack.
          borderColor: SURFACE,
          borderWidth: stacked ? 1 : 0,
          borderRadius: !stacked || top ? end : 0,
        },
        // A stack says its total once, at its end.
        label: stacked
          ? {
              ...label,
              show: values && top,
              formatter: (p: { dataIndex: number }) => fmt(totals[p.dataIndex]),
            }
          : label,
      }
    }),
  }
}
