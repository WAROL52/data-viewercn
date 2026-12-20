/** The variants of the drawings: the same data with another look, after ECharts' examples. */
import type { EChartsCoreOption } from "echarts/core"
import { type ChartModel, variantOf } from "../model/chart.ts"
import type { ChartVariant } from "../model/state.ts"

// An option is plain data whose shape depends on its type: it is read and rewritten here.
// biome-ignore lint/suspicious/noExplicitAny: see above
type Loose = any

/** What a variant is made with. */
export interface Look {
  model: ChartModel
  colors: { text: string; muted: string; grid: string; surface: string }
  fmt: (value: unknown) => string
}

type Change = (option: Loose, look: Look) => Loose

const each = (option: Loose, change: (series: Loose, i: number) => Loose): Loose => ({
  ...option,
  series: option.series.map(change),
})

/** A colour that thins out, along a mark or under a line. */
const fade = (color: string, down: boolean, to = 35) => ({
  type: "linear",
  x: 0,
  y: 0,
  x2: down ? 0 : 1,
  y2: down ? 1 : 0,
  colorStops: [
    { offset: 0, color },
    { offset: 1, color: `color-mix(in srgb, ${color} ${to}%, transparent)` },
  ],
})

const lying = ({ config }: ChartModel): boolean =>
  config.type === "bar" || config.type === "stacked-bar"

/** The categories go round, and the bars grow out from the middle. */
const polar: Change = (option, { model }) => {
  const { grid: _, xAxis, yAxis, dataZoom: _z, ...rest } = option
  const round = lying(model)
  const category = round ? yAxis : xAxis
  const value = round ? xAxis : yAxis
  return each(
    {
      ...rest,
      polar: { radius: ["15%", "75%"], center: ["50%", rest.legend ? "47%" : "50%"] },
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

/** Each bar starts where the one before it ended. */
const waterfall: Change = (option, { model }) => {
  const { values } = model.series[0] as ChartModel["series"][number]
  const starts = values.map((_, i) => values.slice(0, i).reduce((a, b) => a + b, 0))
  const [series] = option.series
  return {
    ...option,
    series: [
      // Holds the bars up, unseen and unsaid: first in the stack, so under them.
      {
        id: "base",
        type: "bar",
        stack: "fall",
        silent: true,
        tooltip: { show: false },
        itemStyle: { color: "transparent" },
        emphasis: { disabled: true },
        data: starts,
      },
      { ...series, stack: "fall", markLine: { data: [] } },
    ],
  }
}

/** Points sized by their value, where there were cells. */
const bubbles = (option: Loose, size: (value: number[]) => number): Loose =>
  each(option, ({ itemStyle: _, label, ...series }) => ({
    ...series,
    type: "scatter",
    symbolSize: size,
    label: {
      ...label,
      color: "#ffffff",
      textBorderColor: "rgba(0, 0, 0, 0.6)",
      textBorderWidth: 2,
    },
    data: series.data.map((d: Loose) => ({ ...d, label: undefined })),
  }))

/** From 8 to 34 across, as the value goes from nothing to the largest. */
const sized =
  (largest: number, at: number, from: number, to: number) =>
  (value: number[]): number =>
    (value[at] as number) > 0 ? from + (to - from) * Math.sqrt((value[at] as number) / largest) : 0

const largestOf = (model: ChartModel): number =>
  Math.max(1, ...model.series.flatMap((s) => s.values))

const recolored = (option: Loose, from: string, to: string): Loose => ({
  ...option,
  visualMap: { ...option.visualMap, inRange: { color: [from, to] } },
})

const rounded = (series: Loose, radius: number): Loose => ({
  ...series,
  itemStyle: { ...series.itemStyle, borderRadius: radius },
})

/** A tree of tiles or rings, each the paler the smaller it is. */
const faded = (nodes: Loose[], largest: number): Loose[] =>
  nodes.map((node) => ({
    ...node,
    itemStyle: { ...node.itemStyle, opacity: 0.35 + 0.65 * (node.value / largest) },
    ...(node.children ? { children: faded(node.children, largest) } : {}),
  }))

const fadedTree: Change = (option) =>
  each(option, (series) => ({
    ...series,
    data: faded(series.data, Math.max(1, ...series.data.map((d: Loose) => d.value))),
  }))

const curve =
  (change: object): Change =>
  (option) =>
    each(option, (series) => ({ ...series, ...change }))

/** What each variant does, by the types that have it where they differ. */
const CHANGES: Record<Exclude<ChartVariant, "default">, Change> = {
  background: curve({
    showBackground: true,
    backgroundStyle: { color: "rgba(128, 128, 128, 0.14)", borderRadius: 4 },
  }),
  pill: (option, look) =>
    each(option, (series) => ({
      ...rounded(series, 24),
      itemStyle: {
        ...series.itemStyle,
        borderRadius: 24,
        borderColor: look.colors.surface,
        borderWidth: 1,
      },
    })),
  gradient: (option, { model }) =>
    each(option, (series, i) => {
      const color = model.series[i]?.color as string
      if (model.config.type === "area")
        return { ...series, areaStyle: { color: fade(color, true, 5), opacity: 0.7 } }
      return {
        ...series,
        itemStyle: { ...series.itemStyle, color: fade(color, !lying(model)) },
      }
    }),
  segments: (option, { model }) =>
    each(option, ({ barMaxWidth, ...series }) => ({
      ...series,
      type: "pictorialBar",
      symbol: "rect",
      symbolRepeat: true,
      symbolSize: lying(model) ? [5, "70%"] : ["70%", 5],
      symbolMargin: 2,
      barMaxWidth,
    })),
  polar,
  waterfall,
  smooth: curve({ smooth: true }),
  step: curve({ step: "middle" }),
  dashed: (option, look) =>
    each(option, (series) => ({
      ...series,
      lineStyle: { ...series.lineStyle, type: "dashed" },
      ...(look.model.config.type === "radar" ? { areaStyle: null } : {}),
    })),
  // Each line is named at its end, and the legend has nothing left to say.
  endLabels: (option, { colors }) => {
    const { legend: _, ...rest } = option
    return each({ ...rest, grid: { ...rest.grid, right: 96 } }, (series) => ({
      ...series,
      endLabel: { show: true, color: colors.text, formatter: "{a}" },
      // Lines that end together have their names one above the other.
      labelLayout: { moveOverlap: "shiftY" },
    }))
  },
  rose: (option) => each(option, (series) => ({ ...series, roseType: "radius" })),
  half: (option, { model }) => {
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
  },
  rounded: (option, { model }) =>
    each(option, (series) => {
      if (model.config.type === "sankey")
        return { ...series, nodeWidth: 14, itemStyle: { borderRadius: 7 } }
      if (model.config.type === "pie") return { ...rounded(series, 10), padAngle: 3 }
      if (model.config.type === "treemap")
        return {
          ...rounded(series, 8),
          itemStyle: { ...rounded(series, 8).itemStyle, gapWidth: 4 },
        }
      return {
        ...rounded(series, 8),
        itemStyle: { ...rounded(series, 8).itemStyle, borderWidth: 3 },
      }
    }),
  inside: (option) =>
    each(option, (series) => ({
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
    })),
  bubbles: (option, { model }) =>
    model.config.type === "calendar"
      ? bubbles(option, sized(largestOf(model), 1, 8, 20))
      : bubbles(option, sized(largestOf(model), 2, 10, 34)),
  warm: (option) => recolored(option, "#fde6c8", "#8a3b00"),
  // The scale in five steps, shown under the cells.
  steps: (option, { colors }) => ({
    ...option,
    grid: { ...option.grid, bottom: 40 },
    visualMap: {
      ...option.visualMap,
      type: "piecewise",
      splitNumber: 5,
      show: true,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      textStyle: { color: colors.muted },
    },
  }),
  faded: fadedTree,
  // The last ring is thin, and its names stand around it.
  outside: (option, { model, colors }) =>
    each(option, (series) => ({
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
    })),
  straight: (option) =>
    each(option, (series) => ({ ...series, lineStyle: { ...series.lineStyle, curveness: 0 } })),
  thick: curve({ nodeWidth: 48, nodeGap: 4 }),
  green: (option, { colors }) =>
    each(recolored(option, "#9be9a8", "#216e39"), (series) => ({
      ...series,
      itemStyle: { borderColor: colors.surface, borderWidth: 2, borderRadius: 3 },
    })),
  shaded: (option) => ({
    ...option,
    radar: {
      ...option.radar,
      splitNumber: 4,
      splitArea: {
        show: true,
        areaStyle: { color: ["rgba(128, 128, 128, 0.16)", "rgba(128, 128, 128, 0.04)"] },
      },
    },
  }),
  dots: curve({ symbol: "circle", symbolSize: 11, lineStyle: { width: 0 } }),
  ring: (option) =>
    each(option, (series) => ({
      ...series,
      startAngle: 90,
      endAngle: -270,
      pointer: { show: false },
      progress: { ...series.progress, roundCap: true },
      detail: { ...series.detail, offsetCenter: [0, 0] },
      title: { ...series.title, offsetCenter: [0, "26%"] },
    })),
  speed: (option, { colors, fmt }) =>
    each(option, (series) => ({
      ...series,
      splitNumber: 5,
      // Under the graduations, which reach the foot of the dial.
      detail: { ...series.detail, offsetCenter: [0, "76%"] },
      title: { ...series.title, offsetCenter: [0, "104%"] },
      pointer: { ...series.pointer, show: true },
      axisTick: { show: true, distance: -14, length: 5, lineStyle: { color: colors.muted } },
      splitLine: { show: true, distance: -14, length: 14, lineStyle: { color: colors.text } },
      axisLabel: {
        show: true,
        distance: 18,
        color: colors.muted,
        fontSize: 10,
        formatter: (v: number) => fmt(Math.round(v)),
      },
    })),
}

/** The option with the look its variant asks for. */
export function withVariant(option: EChartsCoreOption, look: Look): EChartsCoreOption {
  const variant = variantOf(look.model.config)
  if (variant === "default") return option
  // A series of another look is another series: nothing of the look before stays on it.
  return each(CHANGES[variant](option, look), (series) => ({
    ...series,
    id: `${series.id}:${variant}`,
  }))
}
