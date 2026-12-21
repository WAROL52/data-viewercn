/** The styles: how the marks look, whatever they show. Several go together. */
import type { EChartsCoreOption } from "echarts/core"
import { chartOptions } from "../model/chart.ts"
import type { ChartFlag } from "../model/state.ts"
import { each, type Look, type Loose } from "./chart-variants.ts"

const TINT = "rgba(128, 128, 128, 0.1)"
const BANDS = ["rgba(128, 128, 128, 0.14)", "rgba(128, 128, 128, 0.03)"]

/** A colour that thins out, along a mark or under a line. */
const fade = (color: unknown, down: boolean, to = 35): unknown =>
  typeof color === "string"
    ? {
        type: "linear",
        x: 0,
        y: 0,
        x2: down ? 0 : 1,
        y2: down ? 1 : 0,
        colorStops: [
          { offset: 0, color },
          { offset: 1, color: `color-mix(in srgb, ${color} ${to}%, transparent)` },
        ],
      }
    : color

/** Every node of a tree of data, or every datum of a list. */
const deep = (data: Loose[], change: (node: Loose) => Loose): Loose[] =>
  data.map((node) => {
    const changed = change(node)
    return node?.children ? { ...changed, children: deep(node.children, change) } : changed
  })

const itemed = (series: Loose, style: object): Loose => ({
  ...series,
  itemStyle: { ...series.itemStyle, ...style },
})

/** Stripes of the page's colour across a filled mark cut it into pieces. */
const stripes = (color: string) => ({
  symbol: "rect",
  color,
  dashArrayX: [1, 0],
  dashArrayY: [2, 5],
  symbolSize: 1,
})

const FILLED = [
  "bar",
  "pie",
  "funnel",
  "heatmap",
  "treemap",
  "sunburst",
  "scatter",
  "chord",
  "tree",
]

type Style = (series: Loose, look: Look) => Loose

const STYLES: Partial<Record<ChartFlag, Style>> = {
  background: (series) =>
    series.type === "bar"
      ? { ...series, showBackground: true, backgroundStyle: { color: BANDS[0], borderRadius: 4 } }
      : series,
  pill: (series, { colors }) => {
    if (series.type === "bar")
      return itemed(series, { borderRadius: 24, borderColor: colors.surface, borderWidth: 1 })
    if (series.type === "pie") return { ...itemed(series, { borderRadius: 10 }), padAngle: 3 }
    if (series.type === "sankey") return { ...itemed(series, { borderRadius: 7 }), nodeWidth: 14 }
    if (series.type === "gauge")
      return { ...series, progress: { ...series.progress, roundCap: true } }
    if (series.type === "treemap") return itemed(series, { borderRadius: 8, gapWidth: 4 })
    if (series.type === "sunburst") return itemed(series, { borderRadius: 8, borderWidth: 3 })
    return itemed(series, { borderRadius: 6 })
  },
  gradient: (series, { model }) => {
    const down = !(model.config.type === "bar" || model.config.type === "stacked-bar")
    const own = series.itemStyle?.color
    if (series.type === "line")
      return {
        ...series,
        areaStyle: { color: fade(own, true, 0), opacity: series.areaStyle ? 0.7 : 0.45 },
      }
    if (series.type === "radar")
      return {
        ...series,
        data: series.data.map((d: Loose) => ({
          ...d,
          areaStyle: { color: fade(d.itemStyle.color, true, 0), opacity: 0.6 },
        })),
      }
    if (series.type === "gauge")
      return {
        ...series,
        progress: {
          ...series.progress,
          itemStyle: { color: fade(series.progress?.itemStyle?.color, false) },
        },
      }
    // The links of a flow go from one colour to the other: its nodes keep theirs.
    if (series.type === "sankey")
      return { ...series, lineStyle: { ...series.lineStyle, color: "gradient" } }
    return {
      ...itemed(series, own ? { color: fade(own, down) } : {}),
      data: deep(series.data, (node) =>
        node?.itemStyle?.color ? itemed(node, { color: fade(node.itemStyle.color, down) }) : node,
      ),
    }
  },
  segments: (series, { colors }) => {
    if (series.type === "line" || series.type === "radar")
      return { ...series, lineStyle: { ...series.lineStyle, type: "dashed" } }
    return FILLED.includes(series.type) || series.type === "sankey"
      ? itemed(series, { decal: stripes(colors.surface) })
      : series
  },
  // Only lines and areas offer these three.
  smooth: (series) => ({ ...series, smooth: true }),
  step: (series) => ({ ...series, step: "middle" }),
  // Each line is named at its end.
  endLabels: (series, { colors }) => ({
    ...series,
    endLabel: { show: true, color: colors.text, formatter: "{a}" },
    // Lines that end together have their names one above the other.
    labelLayout: { moveOverlap: "shiftY" },
  }),
  inside: (series) =>
    series.type === "pie"
      ? {
          ...series,
          radius: [series.radius[0], "85%"],
          label: {
            ...series.label,
            position: "inside",
            color: "#ffffff",
            textBorderColor: "rgba(0, 0, 0, 0.6)",
            textBorderWidth: 3,
          },
          labelLine: { show: false },
        }
      : series,
  // The last ring is thin, and its names stand around it.
  outside: (series, { model, colors }) =>
    series.type === "sunburst"
      ? {
          ...series,
          radius: [series.radius[0], "72%"],
          levels: [
            {},
            ...model.levels.map((_, i) =>
              i === model.levels.length - 1
                ? { label: { position: "outside", color: colors.text, textBorderWidth: 0 } }
                : {},
            ),
          ],
        }
      : series,
  // Each the paler the smaller it is.
  faded: (series) => {
    const largest = Math.max(1, ...series.data.map((d: Loose) => d.value))
    return {
      ...series,
      data: deep(series.data, (node) =>
        itemed(node, { opacity: Math.min(1, 0.35 + 0.65 * (node.value / largest)) }),
      ),
    }
  },
  straight: (series) =>
    series.type === "sankey"
      ? { ...series, lineStyle: { ...series.lineStyle, curveness: 0 } }
      : series,
  thick: (series) => (series.type === "sankey" ? { ...series, nodeWidth: 48, nodeGap: 4 } : series),
  dots: (series) => ({ ...series, symbol: "circle", symbolSize: 11, lineStyle: { width: 0 } }),
  speed: (series, { colors, fmt }) =>
    series.type === "gauge"
      ? {
          ...series,
          splitNumber: 5,
          pointer: { ...series.pointer, show: true },
          // Under the graduations, which reach the foot of the dial.
          detail: { ...series.detail, offsetCenter: [0, "76%"] },
          title: { ...series.title, offsetCenter: [0, "104%"] },
          axisTick: { show: true, distance: -14, length: 5, lineStyle: { color: colors.muted } },
          splitLine: { show: true, distance: -14, length: 14, lineStyle: { color: colors.text } },
          axisLabel: {
            show: true,
            distance: 18,
            color: colors.muted,
            fontSize: 10,
            formatter: (v: number) => fmt(Math.round(v)),
          },
        }
      : series,
}

const list = (value: Loose): Loose[] => (Array.isArray(value) ? value : [value])
/** Bands behind the categories, which lines and areas lay across. */
const banded = (axis: Loose): Loose => ({
  ...axis,
  splitArea: { show: true, areaStyle: { color: BANDS } },
})

const isDial = (series: Loose): boolean => series.type === "gauge"

const cuts =
  (color: string) =>
  // The same dial, keeping only its graduations; what it does not set is left to ECharts.
  ({ data: _, progress: _p, id, axisLine, ...dial }: Loose) => ({
    ...dial,
    id: `base:cuts:${id}`,
    silent: true,
    z: 10,
    tooltip: { show: false },
    splitNumber: 30,
    splitLine: {
      // ECharts counts from inside the arc: this brings the cuts back onto it.
      distance: -axisLine.lineStyle.width,
      length: axisLine.lineStyle.width,
      lineStyle: { color, width: 3 },
    },
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { show: false },
    pointer: { show: false },
    detail: { show: false },
    title: { show: false },
  })

/** What a style changes of the drawing around the marks. */
function around(option: Loose, chosen: ChartFlag[], look: Look): Loose {
  const { type } = look.model.config
  const back = chosen.includes("background")
  const bars = option.series.some((s: Loose) => s.type === "bar")
  const lines = type === "line" || type === "area" || type === "burnup"
  const next = {
    ...option,
    // ECharts can't move from one gradient of theme colours to another: it fails, so they don't move.
    ...(chosen.includes("gradient")
      ? { animation: false, stateAnimation: { duration: 0 } }
      : { stateAnimation: { duration: 300 } }),
    // Said either way, as a redraw merges into what is there.
    backgroundColor: back && !bars && !lines && type !== "radar" ? TINT : "transparent",
  }
  if (back && lines) next.xAxis = list(option.xAxis).map(banded)
  if (back && option.radar) {
    const shaded = (radar: Loose) => ({
      ...radar,
      splitNumber: 4,
      splitArea: { show: true, areaStyle: { color: BANDS } },
    })
    next.radar = Array.isArray(option.radar) ? option.radar.map(shaded) : shaded(option.radar)
  }
  if (chosen.includes("endLabels")) {
    delete next.legend
    // Small multiples have their own grids.
    if (!Array.isArray(option.grid)) next.grid = { ...option.grid, right: 96 }
  }
  // A dial takes no pattern: cuts are laid over it.
  if (chosen.includes("segments") && type === "gauge")
    next.series = [...option.series, ...option.series.filter(isDial).map(cuts(look.colors.surface))]
  const green = chosen.includes("green")
  if (green || chosen.includes("warm"))
    next.visualMap = {
      ...option.visualMap,
      inRange: { color: green ? ["#9be9a8", "#216e39"] : ["#fde6c8", "#8a3b00"] },
    }
  return next
}

export function withStyle(option: EChartsCoreOption, look: Look): EChartsCoreOption {
  const offered = chartOptions(look.model.config.type).styles
  const chosen = offered.filter((style) => look.model.config.flags.includes(style))
  const next = around(option, chosen, look)
  if (chosen.length === 0) return next
  return each(next, (series) => {
    // What only holds another up stays unseen.
    if (series.id.startsWith("base")) return series
    const styled = chosen.reduce((s, style) => STYLES[style]?.(s, look) ?? s, series)
    return { ...styled, id: `${series.id}:${chosen.join("+")}` }
  })
}
