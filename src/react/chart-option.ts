/** The chart model (Q5, Q22) as ECharts options (ADR 0010). Plain data: nothing here draws. */
import type { EChartsCoreOption } from "echarts/core"
import { type ChartModel, isStacked, OTHER_KEY, variantOf } from "../model/chart"
import { formatNumber, type Translator } from "../model/i18n"
import { monthsOf, waffleCells } from "./chart-layout"
import {
  calendar,
  calendarHeight,
  DIAL,
  escaped,
  gauge,
  gaugeColumns,
  hasLevels,
  levelMarks,
  radar,
  sankey,
  sunburst,
  years,
} from "./chart-shapes"
import { withStyle } from "./chart-styles"
import { type Look, SCALE, type Scale, variantHeight, withVariant } from "./chart-variants"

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
export const markKeys = (model: ChartModel): string[] => {
  if (hasLevels(model)) return levelMarks(model, (label) => label).map((m) => m.id)
  return (model.config.type === "pie" ? model.slices : model.categories).map((m) => m.key)
}

/** Where the drawing keeps what a mark stands for: a series, and indices of its data. */
export function targetOf(
  model: ChartModel,
  mark: number,
): { seriesIndex: number; dataIndex: number[] } {
  const { type, group } = model.config
  const series = model.series.length
  const at = (dataIndex: number, seriesIndex = 0) => ({ seriesIndex, dataIndex: [dataIndex] })
  const all = (length: number, first = 0) => ({
    seriesIndex: 0,
    dataIndex: Array.from({ length }, (_, i) => first + i),
  })
  const key = markKeys(model)[mark] as string
  const variant = variantOf(model.config)
  // A series that holds the others up lies under them.
  if (variant === "waterfall" || variant === "stream") return at(mark, 1)
  // One series of squares for each slice.
  if (variant === "waffle")
    return { seriesIndex: mark, dataIndex: all(waffleCells(model)[mark] as number).dataIndex }
  if (variant === "bullet" || variant === "rings") return at(mark)
  if (type === "radar" && variant === "multiples") return at(0)
  if (variant === "months") {
    const month = key.slice(0, 7)
    const first = model.categories.findIndex((c) => c.key.startsWith(month))
    return at(mark - first, monthsOf(model).indexOf(month))
  }
  // A tree numbers its nodes as the rings and the tiles it comes from do.
  if ((variant === "tree" || variant === "radialTree") && type === "treemap")
    return at(1 + mark * (group ? series + 1 : 1))
  // A heatmap has one cell for each series of a category, a radar one polygon for each series.
  if (type === "heatmap") return all(series, mark * series)
  if (type === "radar") return all(series)
  if (type === "treemap") return at(1 + mark * (group ? series + 1 : 1))
  if (type === "gauge") return at(0, mark)
  // One calendar for each year, its days counted from its first.
  if (type === "calendar") {
    const year = key.slice(0, 4)
    const first = model.categories.findIndex((c) => c.key.startsWith(year))
    return at(mark - first, years(model).indexOf(year))
  }
  if (hasLevels(model))
    return at((levelMarks(model, (label) => label)[mark] as { dataIndex: number }).dataIndex)
  return at(mark)
}

const lies = (type: ChartModel["config"]["type"]): boolean =>
  type === "bar" || type === "stacked-bar"

/** Lying bars need room for each category, more when several bars share it. */
export function chartHeight(model: ChartModel, width = 640): number {
  const { type } = model.config
  const own = variantHeight(model, width)
  if (own !== undefined) return own
  if (type === "calendar") return calendarHeight(model)
  if (type === "gauge")
    return Math.ceil(model.categories.length / gaugeColumns(model, width)) * DIAL
  if (type === "radar") return 380
  if (type === "sunburst") return 420
  if (type === "sankey")
    return model.config.flags.includes("vertical")
      ? 420
      : Math.max(HEIGHT, ...model.levels.map((l) => l.nodes.length * 28))
  if (type === "heatmap") return Math.max(HEIGHT, model.series.length * 36 + 60)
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
  /** The graded colors and the zones, as the stylesheet sets them: `readScale`. */
  scale?: Scale
  /** The mark that has the focus. */
  focused?: number | undefined
}

export function chartOption(input: ChartOptionInput): EChartsCoreOption {
  const look: Look = {
    model: input.model,
    width: input.width,
    locale: input.locale,
    scale: input.scale ?? SCALE,
    colors: { text: TEXT, muted: MUTED, grid: LINE, surface: SURFACE },
    fmt: (v) => formatNumber(Number(v), input.locale),
    name: (label, key) => nameOf(input.t, label, key),
  }
  return withStyle(withVariant(plain(input), look), look)
}

/** The option of a type, before its variant. */
function plain(input: ChartOptionInput): EChartsCoreOption {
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

  if (type === "heatmap")
    return heatmap(model, t, fmt, { ...common, tooltip }, values, input.scale ?? SCALE)
  if (type === "treemap") return treemap(model, t, fmt, { ...common, tooltip }, values)
  const shaped = { sunburst, sankey, calendar, radar, gauge }
  if (type in shaped)
    return shaped[type as keyof typeof shaped]({
      model,
      locale,
      width,
      focused: input.focused,
      common: { ...common, tooltip },
      fmt,
      name: (label, key) => nameOf(t, label, key),
      colors: { text: TEXT, muted: MUTED, grid: LINE, surface: SURFACE },
      scale: input.scale ?? SCALE,
    })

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
      // The hole of a donut has room for the total.
      ...(flags.includes("donut") && flags.includes("centerTotal")
        ? {
            title: {
              text: fmt(model.total),
              left: "center",
              top: listed ? "46%" : "50%",
              textVerticalAlign: "middle",
              textStyle: { color: TEXT, fontSize: 22 },
            },
          }
        : {}),
      series: [
        {
          id: "series:",
          universalTransition: true,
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
            key: s.key,
            value: s.value,
            itemStyle: { color: s.color },
            emphasis: { itemStyle: { color: s.color } },
          })),
        },
      ],
    }
  }

  const horizontal = lies(type)
  const stacked = isStacked(type) || (type === "area" && flags.includes("stack"))
  // A burn-up is two areas, one on the other.
  const filled = type === "area" || type === "burnup"
  const zoom = flags.includes("zoom")
  const lines = type === "line" || filled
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
      // Zoomed in, there is room for more names than the whole chart has.
      interval: horizontal ? 0 : zoom ? "auto" : every - 1,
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
  const normalized = stacked && flags.includes("percent")
  // Of the stacks when series pile up, else of every value. A normalized stack is always 100.
  const measured = stacked ? totals : model.series.flatMap((s) => s.values)
  const average = measured.reduce((a, b) => a + b, 0) / Math.max(1, measured.length)
  const averaged = flags.includes("average") && !normalized
  const markLine = (i: number) => ({
    silent: true,
    symbol: "none",
    lineStyle: { color: TEXT, type: "dashed" },
    label: { color: TEXT, position: "insideEndTop", formatter: () => fmt(average) },
    data: averaged && i === 0 ? [horizontal ? { xAxis: average } : { yAxis: average }] : [],
  })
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
    ...(zoom
      ? {
          dataZoom: [
            {
              type: "slider",
              ...(horizontal
                ? { yAxisIndex: 0, width: 16, right: 8 }
                : { xAxisIndex: 0, height: 16, bottom: keyed ? 28 : 4 }),
            },
          ],
        }
      : {}),
    grid: {
      left: 8,
      right: zoom && horizontal ? 64 : 32,
      top: 24,
      bottom: (keyed ? 32 : 8) + (zoom && !horizontal ? 28 : 0),
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: horizontal ? value : category,
    yAxis: horizontal ? category : value,
    series: model.series.map((s, i) => {
      const colored = { itemStyle: { color: s.color }, emphasis: { itemStyle: { color: s.color } } }
      // Everything a change may turn off is said, as a redraw merges into what is there.
      const shared = {
        id: `series:${s.key}`,
        universalTransition: true,
        name: seriesNames[i],
        data: s.values,
        stack: stacked ? "all" : null,
        markLine: markLine(i),
        ...colored,
      }
      if (lines)
        return {
          ...shared,
          type: "line",
          symbol: "circle",
          symbolSize: 8,
          showSymbol: flags.includes("points"),
          lineStyle: { color: s.color, width: 2 },
          areaStyle: filled ? { color: s.color, opacity: stacked ? 0.5 : 0.18 } : null,
          label: { ...label, position: "top" },
        }
      const top = i === model.series.length - 1
      return {
        ...shared,
        type: "bar",
        barMaxWidth: BAR,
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

type Common = Record<string, unknown> & { tooltip: Record<string, unknown> }
type Format = (value: unknown) => string

/** The two ends of the colours of a heatmap, and the value from which its text turns light. */
const DARK_FROM = 0.55

/** Categories across, series down, each cell as dark as its value is high. */
function heatmap(
  model: ChartModel,
  t: Translator,
  fmt: Format,
  common: Common,
  values: boolean,
  scale: Scale,
): EChartsCoreOption {
  const across = model.categories.map((c) => nameOf(t, c.label, c.key))
  const down = model.series.map((s) => nameOf(t, s.label, s.key))
  const max = Math.max(1, ...model.series.flatMap((s) => s.values))
  const axis = (data: string[]) => ({
    type: "category",
    data,
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { color: MUTED },
  })
  return {
    ...common,
    tooltip: {
      ...common.tooltip,
      trigger: "item",
      formatter: (p: { value: [number, number, number] }) => {
        const [x, y, value] = p.value
        return `${escaped(across[x] as string)} · ${escaped(down[y] as string)}: <b>${fmt(value)}</b>`
      },
    },
    grid: {
      left: 8,
      right: 8,
      top: 8,
      bottom: 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: axis(across),
    yAxis: { ...axis(down), inverse: true },
    visualMap: { show: false, min: 0, max, inRange: { color: scale.heat } },
    series: [
      {
        id: "cells",
        type: "heatmap",
        itemStyle: { borderColor: SURFACE, borderWidth: 2 },
        label: { show: values, formatter: (p: { value: number[] }) => fmt(p.value[2]) },
        data: model.categories.flatMap((_, x) =>
          model.series.map((s, y) => {
            const value = s.values[x] as number
            return {
              value: [x, y, value],
              label: { color: value / max > DARK_FROM ? "#ffffff" : "#0b0b0b" },
            }
          }),
        ),
      },
    ],
  }
}

/** A tile for each category, as large as its value, holding a tile for each series. */
function treemap(
  model: ChartModel,
  t: Translator,
  fmt: Format,
  common: Common,
  values: boolean,
): EChartsCoreOption {
  const grouped = Boolean(model.config.group)
  const text = (p: { name: string; value: number }) =>
    values ? `${p.name}\n${fmt(p.value)}` : p.name
  return {
    ...common,
    tooltip: {
      ...common.tooltip,
      trigger: "item",
      formatter: (p: { name: string; value: number }) =>
        `${escaped(p.name)}: <b>${fmt(p.value)}</b>`,
    },
    series: [
      {
        id: "tiles",
        type: "treemap",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        itemStyle: { borderColor: SURFACE, borderWidth: 1, gapWidth: 2 },
        // White with a dark edge reads on every colour of the palette.
        label: {
          color: "#ffffff",
          textBorderColor: "rgba(0, 0, 0, 0.6)",
          textBorderWidth: 3,
          formatter: text,
        },
        upperLabel: { show: grouped, height: 20, color: TEXT },
        data: model.categories.map((c, x) => ({
          name: nameOf(t, c.label, c.key),
          key: c.key,
          value: model.series.reduce((a, s) => a + (s.values[x] as number), 0),
          itemStyle: { color: c.color },
          ...(grouped
            ? {
                children: model.series.map((s) => ({
                  name: nameOf(t, s.label, s.key),
                  key: c.key,
                  value: s.values[x] as number,
                  itemStyle: { color: s.color },
                })),
              }
            : {}),
        })),
      },
    ],
  }
}
