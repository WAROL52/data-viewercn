/** The variants: other ways of showing the same data, after ECharts' examples. */

import type { EChartsCoreOption } from "echarts/core"
import { type ChartModel, variantOf } from "../model/chart"
import { dateFormat } from "../model/intl"
import type { ChartVariant } from "../model/state"
import { monthsOf, PANEL, panelColumns, panelRows, waffleCells } from "./chart-layout"

// An option is plain data whose shape depends on its type: it is read and rewritten here.
// biome-ignore lint/suspicious/noExplicitAny: see above
export type Loose = any

/** The colors that are graded or in zones, which a stylesheet sets with these properties. */
export interface Scale {
  /** `--chart-heat-low`, `--chart-heat-high`: heatmaps and calendars. */
  heat: [string, string]
  /** `--chart-green-low`, `--chart-green-high`: the "green" style. */
  green: [string, string]
  /** `--chart-warm-low`, `--chart-warm-high`: the "warm" style. */
  warm: [string, string]
  /** `--chart-bad`, `--chart-warn`, `--chart-good`: the zones of a dial. */
  zones: [string, string, string]
}

export const SCALE: Scale = {
  heat: ["#cde2fb", "#104281"],
  green: ["#9be9a8", "#216e39"],
  warm: ["#fde6c8", "#8a3b00"],
  zones: ["#d03b3b", "#d28e05", "#0c8f3c"],
}

/**
 * The scale a stylesheet sets on an element. A colour that is graded must be a real colour, as a
 * `var()` can't be graded from, so it is read here.
 */
export function readScale(element: Element): Scale {
  const style = getComputedStyle(element)
  const get = (name: string, fallback: string): string =>
    style.getPropertyValue(name).trim() || fallback
  return {
    heat: [get("--chart-heat-low", SCALE.heat[0]), get("--chart-heat-high", SCALE.heat[1])],
    green: [get("--chart-green-low", SCALE.green[0]), get("--chart-green-high", SCALE.green[1])],
    warm: [get("--chart-warm-low", SCALE.warm[0]), get("--chart-warm-high", SCALE.warm[1])],
    zones: [
      get("--chart-bad", SCALE.zones[0]),
      get("--chart-warn", SCALE.zones[1]),
      get("--chart-good", SCALE.zones[2]),
    ],
  }
}

/** What a variant or a style is made with. */
export interface Look {
  model: ChartModel
  width: number
  scale: Scale
  colors: { text: string; muted: string; grid: string; surface: string }
  fmt: (value: unknown) => string
  locale: string
  name: (label: string, key: string) => string
}

type Change = (option: Loose, look: Look) => Loose

export const each = (option: Loose, change: (series: Loose, i: number) => Loose): Loose => ({
  ...option,
  series: option.series.map(change),
})

const lying = ({ config }: ChartModel): boolean =>
  config.type === "bar" || config.type === "stacked-bar"

const namesOf = ({ model, name }: Look): string[] => model.series.map((s) => name(s.label, s.key))

const categoriesOf = ({ model, name }: Look): string[] =>
  model.categories.map((c) => name(c.label, c.key))

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0)

const largestOf = (model: ChartModel): number =>
  Math.max(1, ...model.series.flatMap((s) => s.values))

/** The categories go round, and the bars grow out from the middle. */
const polar: Change = (option, { model }) => {
  const { grid: _, xAxis, yAxis, dataZoom: _z, ...rest } = option
  const round = lying(model)
  const category = round ? yAxis : xAxis
  const value = round ? xAxis : yAxis
  return each(
    {
      ...rest,
      polar: { radius: ["15%", "70%"], center: ["50%", rest.legend ? "47%" : "50%"] },
      angleAxis: { ...(round ? value : category), ...(round ? {} : { startAngle: 90 }) },
      radiusAxis: { ...(round ? category : value), z: 10 },
    },
    ({ markLine: _m, itemStyle, ...series }) => ({
      ...series,
      itemStyle: { color: itemStyle.color },
      coordinateSystem: "polar",
      label: { show: false },
    }),
  )
}

/** A series that holds others up, unseen and unsaid. */
const base = (type: "bar" | "line", stack: string, data: number[]) => ({
  id: "base",
  type,
  stack,
  silent: true,
  symbol: "none",
  tooltip: { show: false },
  lineStyle: { opacity: 0 },
  itemStyle: { color: "transparent" },
  emphasis: { disabled: true },
  data,
})

/** Each bar starts where the one before it ended. */
const waterfall: Change = (option, { model }) => {
  const { values } = model.series[0] as ChartModel["series"][number]
  const starts = values.map((_, i) => sum(values.slice(0, i)))
  const [series] = option.series
  return {
    ...option,
    // First in the stack, so under the bars.
    series: [base("bar", "fall", starts), { ...series, stack: "fall", markLine: { data: [] } }],
  }
}

/** The largest first, and a line of what they add up to. */
const pareto: Change = (option, { model, colors, fmt }) => {
  const { values } = model.series[0] as ChartModel["series"][number]
  const whole = Math.max(1, sum(values))
  const running = values.map((_, i) => sum(values.slice(0, i + 1)))
  const [series] = option.series
  return {
    ...option,
    series: [
      {
        ...series,
        markLine: { data: [] },
        // Inside the bar, away from the figures of the line.
        label: { ...series.label, position: "insideTop", color: "#ffffff" },
      },
      {
        id: "running",
        type: "line",
        symbol: "circle",
        symbolSize: 7,
        itemStyle: { color: colors.text },
        lineStyle: { color: colors.text, width: 2 },
        label: {
          show: true,
          position: "top",
          color: colors.muted,
          formatter: (p: { value: number }) => `${fmt(Math.round((p.value / whole) * 100))}%`,
        },
        data: running,
      },
    ],
  }
}

/** A small chart for each series, all on the same scale. */
const panels = (option: Loose, look: Look): Loose => {
  const { model, width, colors } = look
  const names = namesOf(look)
  const columns = panelColumns(width, names.length)
  const { grid: _, xAxis, yAxis, legend: _l, dataZoom: _z, ...rest } = option
  const max = largestOf(model)
  const left = (i: number): number => ((i % columns) / columns) * 100
  const top = (i: number): number => Math.floor(i / columns) * PANEL
  const flat = lying(model)
  // Every category is named, cut to the room it has.
  const room = (width * (100 / columns - 3)) / 100 / Math.max(1, model.categories.length) - 2
  const scoped = (axis: Loose, i: number, category: boolean) => ({
    ...axis,
    gridIndex: i,
    ...(category
      ? {
          axisLabel: {
            ...axis.axisLabel,
            interval: 0,
            ...(flat ? {} : { width: room, overflow: "truncate" }),
          },
        }
      : { max }),
  })
  return {
    ...rest,
    title: names.map((text, i) => ({
      text,
      left: `${left(i) + 100 / columns / 2}%`,
      top: top(i),
      textAlign: "center",
      textStyle: { color: colors.text, fontSize: 13 },
    })),
    grid: names.map((_, i) => ({
      left: `${left(i) + 1}%`,
      width: `${100 / columns - 3}%`,
      top: top(i) + 30,
      height: PANEL - 60,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    })),
    xAxis: names.map((_, i) => scoped(xAxis, i, !flat)),
    yAxis: names.map((_, i) => scoped(yAxis, i, flat)),
    series: option.series.map(({ markLine: _m, stack: _s, ...series }: Loose, i: number) => ({
      ...series,
      xAxisIndex: i,
      yAxisIndex: i,
      label: { show: false },
    })),
  }
}

/** Centres and radius of the small radars, in pixels. */
export function radarPanels(width: number, count: number): { x: number; y: number }[] {
  const columns = panelColumns(width, count)
  return Array.from({ length: count }, (_, i) => ({
    x: (((i % columns) + 0.5) / columns) * width,
    y: Math.floor(i / columns) * PANEL + PANEL / 2 + 12,
  }))
}

const radars = (option: Loose, look: Look): Loose => {
  const { width, colors } = look
  const names = namesOf(look)
  const places = radarPanels(width, names.length)
  const [series] = option.series
  const { legend: _, radar, ...rest } = option
  return {
    ...rest,
    title: places.map((at, i) => ({
      text: names[i],
      left: at.x,
      top: at.y - PANEL / 2 - 10,
      textAlign: "center",
      textStyle: { color: colors.text, fontSize: 13 },
    })),
    radar: places.map((at) => ({
      ...radar,
      center: [at.x, at.y],
      radius: PANEL / 2 - 42,
      axisName: { color: colors.muted, fontSize: 10 },
    })),
    series: series.data.map((data: Loose, i: number) => ({
      ...series,
      id: `polygon:${i}`,
      radarIndex: i,
      data: [data],
    })),
  }
}

/** Where each series ranks among the others, category by category. */
const bump: Change = (option, { model, colors }) => {
  const ranks = model.series.map((s, i) =>
    s.values.map(
      (value, c) =>
        1 +
        model.series.filter((other, j) => {
          const theirs = other.values[c] as number
          return theirs > value || (theirs === value && j < i)
        }).length,
    ),
  )
  const { legend: _, ...rest } = option
  return each(
    {
      ...rest,
      grid: { ...rest.grid, right: 96, bottom: 8 },
      yAxis: {
        ...rest.yAxis,
        inverse: true,
        min: 1,
        max: model.series.length,
        interval: 1,
        axisLabel: { color: colors.muted, formatter: (v: number) => `#${v}` },
      },
    },
    ({ markLine: _m, ...series }, i) => ({
      ...series,
      data: ranks[i],
      symbol: "circle",
      symbolSize: 14,
      lineStyle: { ...series.lineStyle, width: 4 },
      label: { show: false },
      endLabel: { show: true, color: colors.text, formatter: "{a}" },
    }),
  )
}

/** Areas piled around a middle line, as a river. */
const stream: Change = (option, { model }) => {
  const totals = model.categories.map((_, c) => sum(model.series.map((s) => s.values[c] as number)))
  const widest = Math.max(1, ...totals)
  return {
    ...option,
    // Where the river starts says nothing: no axis to read it on.
    yAxis: { ...option.yAxis, show: false, max: widest },
    series: [
      base(
        "line",
        "all",
        totals.map((total) => (widest - total) / 2),
      ),
      ...option.series.map(({ markLine: _, ...series }: Loose) => ({
        ...series,
        stack: "all",
        smooth: true,
        symbol: "none",
        label: { show: false },
        areaStyle: { color: series.itemStyle.color, opacity: 0.7 },
      })),
    ],
  }
}

/** The slices, the widest at the top. */
const funnel: Change = (option, { model }) => {
  const listed = model.config.flags.includes("legend")
  const { title: _, ...rest } = option
  return each(rest, ({ radius: _r, center: _c, ...series }) => ({
    ...series,
    type: "funnel",
    sort: "none",
    left: "12%",
    width: "64%",
    top: 8,
    bottom: listed ? 40 : 8,
    gap: 2,
    labelLine: { show: true },
    label: { ...series.label, position: "right" },
  }))
}

/** A hundred squares, shared out as the slices are. */
const waffle: Change = (option, look) => {
  const { model, width, fmt, name } = look
  const cells = waffleCells(model)
  const side = 270
  const listed = model.config.flags.includes("legend")
  const axis = { type: "category", show: false, data: Array.from({ length: 10 }, (_, i) => `${i}`) }
  let filled = 0
  const series = model.slices.map((slice, i) => {
    const first = filled
    filled += cells[i] as number
    return {
      id: `cells:${slice.key}`,
      type: "scatter",
      name: name(slice.label, slice.key),
      symbol: "rect",
      symbolSize: side / 10 - 3,
      itemStyle: { color: slice.color },
      emphasis: { scale: false },
      data: Array.from({ length: cells[i] as number }, (_, n) => ({
        value: [(first + n) % 10, Math.floor((first + n) / 10)],
        key: slice.key,
      })),
    }
  })
  return {
    animation: option.animation,
    textStyle: option.textStyle,
    tooltip: {
      ...option.tooltip,
      formatter: (p: { seriesIndex: number; seriesName: string }) => {
        const slice = model.slices[p.seriesIndex] as ChartModel["slices"][number]
        return `${p.seriesName}: <b>${fmt(slice.value)}</b> (${fmt(slice.percent)}%)`
      },
    },
    ...(listed ? { legend: option.legend } : {}),
    grid: { left: (width - side) / 2, top: 10, width: side, height: side },
    xAxis: axis,
    yAxis: axis,
    series,
  }
}

/** Points sized by their value, where there were cells. */
const bubbles: Change = (option, { model }) => {
  const calendar = model.config.type === "calendar"
  const [at, from, to] = calendar ? [1, 8, 20] : [2, 10, 34]
  const largest = largestOf(model)
  return each(option, ({ itemStyle: _, label, ...series }) => ({
    ...series,
    type: "scatter",
    symbolSize: (value: number[]) =>
      (value[at] as number) > 0
        ? from + (to - from) * Math.sqrt((value[at] as number) / largest)
        : 0,
    label: {
      ...label,
      color: "#ffffff",
      textBorderColor: "rgba(0, 0, 0, 0.6)",
      textBorderWidth: 2,
    },
    data: series.data.map((d: Loose) => ({ ...d, label: undefined })),
  }))
}

/** The cells, with what each column and each row adds up to beside them. */
const totals: Change = (option, look) => {
  const { model, colors, fmt } = look
  const across = model.categories.map((_, c) => sum(model.series.map((s) => s.values[c] as number)))
  const down = model.series.map((s) => sum(s.values))
  const hidden = { show: false }
  const bar = {
    type: "bar",
    itemStyle: { color: colors.muted },
    label: {
      show: true,
      color: colors.text,
      formatter: (p: { value: number }) => fmt(p.value),
    },
  }
  return {
    ...option,
    visualMap: { ...option.visualMap, seriesIndex: 0 },
    grid: [
      { ...option.grid, top: 72, right: 96 },
      { left: option.grid.left, right: 96, top: 16, height: 48, outerBoundsMode: "none" },
      { right: 8, width: 80, top: 72, bottom: 34, outerBoundsMode: "none" },
    ],
    xAxis: [
      option.xAxis,
      { type: "category", gridIndex: 1, data: option.xAxis.data, show: false },
      // Room for the figure after the longest bar.
      { type: "value", gridIndex: 2, max: Math.max(1, ...down) * 1.5, ...hidden },
    ],
    yAxis: [
      option.yAxis,
      { type: "value", gridIndex: 1, ...hidden },
      { type: "category", gridIndex: 2, data: option.yAxis.data, inverse: true, show: false },
    ],
    series: [
      option.series[0],
      {
        ...bar,
        id: "across",
        xAxisIndex: 1,
        yAxisIndex: 1,
        label: { ...bar.label, position: "top" },
        data: across,
      },
      {
        ...bar,
        id: "down",
        xAxisIndex: 2,
        yAxisIndex: 2,
        label: { ...bar.label, position: "right" },
        data: down,
      },
    ],
  }
}

/** The nodes of a tree of tiles or rings, joined to one root. */
const tree =
  (radial: boolean): Change =>
  (option, { model, colors, fmt }) => {
    const [series] = option.series
    const { title: _, ...rest } = option
    return {
      ...rest,
      series: [
        {
          id: "tree",
          type: "tree",
          layout: radial ? "radial" : "orthogonal",
          ...(radial ? {} : { left: 56, right: 96, top: 8, bottom: 8 }),
          symbol: "circle",
          symbolSize: 9,
          roam: false,
          expandAndCollapse: false,
          initialTreeDepth: -1,
          lineStyle: { color: colors.grid },
          emphasis: { focus: "ancestor" },
          label: {
            color: colors.text,
            position: radial ? undefined : "left",
            fontSize: 11,
            formatter: (p: { name: string; value: number }) => `${p.name} ${fmt(p.value)}`,
          },
          leaves: { label: radial ? {} : { position: "right" } },
          data: [
            {
              name: "Σ",
              value: model.total,
              itemStyle: { color: colors.muted },
              children: series.data,
            },
          ],
        },
      ],
    }
  }

/** A flow drawn round a circle: who is linked to whom. */
const chord: Change = (option, { colors }) =>
  each(option, ({ data, links, label, tooltip }) => ({
    id: "chord",
    type: "chord",
    radius: ["62%", "70%"],
    center: ["50%", "50%"],
    padAngle: 2,
    emphasis: { focus: "adjacency" },
    lineStyle: { color: "source", opacity: 0.35 },
    label: { show: true, color: colors.text, formatter: label.formatter },
    tooltip,
    data,
    links,
  }))

/** The room a month takes. */
export const MONTH = { width: 190, height: 160 }

export const monthColumns = (width: number): number => Math.max(1, Math.floor(width / MONTH.width))

/** One small calendar for each month that has a day to show. */
const months: Change = (option, { model, width, locale }) => {
  const named = dateFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
  const [first] = option.series
  const [frame] = option.calendar
  const shown = monthsOf(model)
  const columns = monthColumns(width)
  const data = option.series.flatMap((s: Loose) => s.data)
  return {
    ...option,
    calendar: shown.map((month, i) => ({
      ...frame,
      range: month,
      orient: "horizontal",
      left: (i % columns) * MONTH.width + 36,
      top: Math.floor(i / columns) * MONTH.height + 32,
      right: undefined,
      cellSize: [22, 18],
      yearLabel: { show: false },
      monthLabel: { ...frame.monthLabel, formatter: named.format(new Date(`${month}-01`)) },
    })),
    series: shown.map((month, calendarIndex) => ({
      ...first,
      id: `days:${month}`,
      calendarIndex,
      data: data.filter((d: Loose) => d.key.startsWith(month)),
    })),
  }
}

/** Half a turn: of a pie, or of a dial. */
const half: Change = (option, { model }) => {
  if (model.config.type === "gauge")
    return each(option, (series) => ({
      ...series,
      startAngle: 180,
      endAngle: 0,
      detail: { ...series.detail, offsetCenter: [0, "-5%"] },
      title: { ...series.title, offsetCenter: [0, "22%"] },
    }))
  const inner = model.config.flags.includes("donut") ? "55%" : 0
  return each(
    { ...option, ...(option.title ? { title: { ...option.title, top: "68%" } } : {}) },
    (series) => ({
      ...series,
      startAngle: 180,
      endAngle: 360,
      radius: [inner, "110%"],
      center: ["50%", "75%"],
    }),
  )
}

const ring: Change = (option) =>
  each(option, (series) => ({
    ...series,
    startAngle: 90,
    endAngle: -270,
    pointer: { show: false },
    progress: { ...series.progress, show: true, roundCap: true },
    detail: { ...series.detail, offsetCenter: [0, 0] },
    title: { ...series.title, offsetCenter: [0, "26%"] },
  }))

/** One dial, a ring for each category. */
const rings: Change = (option, { fmt }) => {
  const [first] = option.series
  const data = option.series.map((s: Loose) => s.data[0])
  const step = 90 / Math.max(1, data.length)
  return {
    ...option,
    series: [
      {
        ...first,
        id: "rings",
        center: ["50%", "50%"],
        radius: "90%",
        startAngle: 90,
        endAngle: -270,
        pointer: { show: false },
        progress: { show: true, overlap: false, roundCap: true, clip: false, width: 12 },
        axisLine: {
          lineStyle: { width: Math.min(120, data.length * 14), color: [[1, "transparent"]] },
        },
        detail: { show: false },
        title: { ...first.title, fontSize: 12 },
        data: data.map((d: Loose, i: number) => ({
          ...d,
          name: `${d.name}  ${fmt(d.value)}`,
          itemStyle: { color: option.series[i].progress.itemStyle.color },
          title: { offsetCenter: [0, `${-45 + step * (i + 0.5)}%`] },
        })),
      },
    ],
  }
}

/** Straight bars against a line at the target. */
const bullet: Change = (option, look) => {
  const { model, colors, fmt } = look
  const data = option.series.map((s: Loose) => ({
    ...s.data[0],
    itemStyle: { color: s.progress.itemStyle.color },
  }))
  return {
    animation: option.animation,
    textStyle: option.textStyle,
    tooltip: option.tooltip,
    grid: {
      left: 8,
      right: 56,
      top: 24,
      bottom: 8,
      outerBoundsMode: "same",
      outerBoundsContain: "axisLabel",
    },
    xAxis: {
      type: "value",
      max: Math.max(model.target, largestOf(model)),
      axisLabel: { color: colors.muted },
      splitLine: { show: false },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: categoriesOf(look),
      axisTick: { show: false },
      axisLabel: { color: colors.muted },
    },
    series: [
      {
        id: "bullet",
        type: "bar",
        barWidth: 16,
        showBackground: true,
        backgroundStyle: { color: "rgba(128, 128, 128, 0.18)" },
        label: {
          show: model.config.flags.includes("values"),
          position: "right",
          color: colors.text,
          formatter: (p: { value: number }) => fmt(p.value),
        },
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: colors.text, width: 2 },
          label: { color: colors.text, formatter: () => fmt(model.target) },
          data: [{ xAxis: model.target }],
        },
        data,
      },
    ],
  }
}

/** A running total changes the data itself, which the model does: the drawing stays. */
const CHANGES: Record<Exclude<ChartVariant, "default" | "cumulative">, Change> = {
  polar,
  waterfall,
  pareto,
  multiples: (option, look) =>
    look.model.config.type === "radar" ? radars(option, look) : panels(option, look),
  bump,
  stream,
  rose: (option) => each(option, (series) => ({ ...series, roseType: "radius" })),
  half,
  funnel,
  waffle,
  bubbles,
  totals,
  tree: tree(false),
  radialTree: tree(true),
  chord,
  months,
  ring,
  rings,
  bullet,
}

/** The option showing the data the way its variant does. */
export function withVariant(option: EChartsCoreOption, look: Look): EChartsCoreOption {
  const variant = variantOf(look.model.config)
  if (variant === "default" || variant === "cumulative") return option
  // Another way of showing is another series: nothing of the one before stays on it.
  return each(CHANGES[variant](option, look), (series) => ({
    ...series,
    id: `${series.id}:${variant}`,
  }))
}

/** How high a variant needs to be, where it differs from its type. */
export function variantHeight(model: ChartModel, width: number): number | undefined {
  const variant = variantOf(model.config)
  if (variant === "polar") return 420
  if (variant === "waffle") return 320
  if (variant === "multiples") return panelRows(width, model.series.length) * PANEL
  if (variant === "months")
    return Math.ceil(monthsOf(model).length / monthColumns(width)) * MONTH.height + 8
  if (variant === "tree") {
    const leaves = model.paths.length || model.categories.length * model.series.length
    return Math.max(360, leaves * 18)
  }
  if (variant === "radialTree") return 560
  if (variant === "chord") return 460
  if (variant === "rings") return 380
  if (variant === "bullet") return model.categories.length * 44 + 64
  return undefined
}
