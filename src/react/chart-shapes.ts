/** The options of the charts that have their own shape: rings, flows, calendar, radar, gauge. */

import type { EChartsCoreOption } from "echarts/core"
import { type ChartModel, TOTAL_KEY } from "../model/chart"
import { dateFormat } from "../model/intl"
import type { ChartFlag } from "../model/state"
import type { Scale } from "./chart-variants"

/** What a drawing is made with. */
export interface Shape {
  model: ChartModel
  locale: string
  width: number
  /** The mark that has the focus, for the drawings that can't point at it by its data. */
  focused: number | undefined
  common: Record<string, unknown> & { tooltip: Record<string, unknown> }
  fmt: (value: unknown) => string
  name: (label: string, key: string) => string
  colors: { text: string; muted: string; grid: string; surface: string }
  scale: Scale
}

export const escaped = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** A node of a sunburst, with the nodes under it in the order of their field. */
export interface Branch {
  key: string
  field: string
  name: string
  value: number
  itemStyle: { color: string }
  children?: Branch[]
}

export function branches(
  model: ChartModel,
  name: Shape["name"],
  depth = 0,
  paths = model.paths,
): Branch[] {
  const level = model.levels[depth]
  if (!level) return []
  const { sort } = model.config
  const found = level.nodes.flatMap((node) => {
    const under = paths.filter((p) => p.keys[depth] === node.key)
    if (under.length === 0) return []
    const children = branches(model, name, depth + 1, under)
    return [
      {
        key: node.key,
        field: level.field,
        name: name(node.label, node.key),
        value: under.reduce((sum, p) => sum + p.value, 0),
        itemStyle: { color: node.color },
        ...(children.length ? { children } : {}),
      },
    ]
  })
  const dir = sort === "asc" ? 1 : -1
  return sort === "none" ? found : found.sort((a, b) => dir * (a.value - b.value))
}

const flagged = ({ model }: Shape, flag: ChartFlag): boolean => model.config.flags.includes(flag)

const pointed = (shape: Shape, formatter: unknown) => ({
  ...shape.common.tooltip,
  trigger: "item",
  formatter,
})

const named =
  ({ fmt }: Shape) =>
  (p: { name: string; value: unknown }) =>
    `${escaped(p.name)}: <b>${fmt(p.value)}</b>`

/** A label whose dark edge lets white read on every colour of the palette. */
const onColor = { color: "#ffffff", textBorderColor: "rgba(0, 0, 0, 0.6)", textBorderWidth: 3 }

export function sunburst(shape: Shape): EChartsCoreOption {
  const { model, fmt, colors, name } = shape
  const hole = flagged(shape, "donut")
  const values = flagged(shape, "values")
  return {
    ...shape.common,
    tooltip: pointed(shape, named(shape)),
    ...(hole && flagged(shape, "centerTotal")
      ? {
          title: {
            text: fmt(model.total),
            left: "center",
            top: "middle",
            textStyle: { color: colors.text, fontSize: 20 },
          },
        }
      : {}),
    series: [
      {
        id: "rings",
        type: "sunburst",
        radius: [hole ? "25%" : 0, "95%"],
        // The data comes sorted already.
        sort: null,
        nodeClick: flagged(shape, "drill") ? "rootToNode" : false,
        emphasis: { focus: "ancestor" },
        itemStyle: { borderColor: colors.surface, borderWidth: 1 },
        label: {
          ...onColor,
          rotate: flagged(shape, "rotate") ? "tangential" : "radial",
          minAngle: 8,
          formatter: (p: { name: string; value: number }) =>
            values ? `${p.name} ${fmt(p.value)}` : p.name,
        },
        data: branches(model, name),
      },
    ],
  }
}

/** The nodes of a flow, level after level, and what goes from one to the next. */
export function flow(model: ChartModel, name: Shape["name"]) {
  const id = (depth: number, key: string): string => `${depth}:${key}`
  const nodes = model.levels.flatMap((level, depth) =>
    level.nodes.map((node) => ({
      name: id(depth, node.key),
      key: node.key,
      field: level.field,
      text: name(node.label, node.key),
      itemStyle: { color: node.color },
    })),
  )
  const sums = new Map<string, { source: string; target: string; value: number }>()
  for (const path of model.paths)
    for (let depth = 0; depth + 1 < path.keys.length; depth++) {
      const source = id(depth, path.keys[depth] as string)
      const target = id(depth + 1, path.keys[depth + 1] as string)
      const link = sums.get(`${source}>${target}`) ?? { source, target, value: 0 }
      link.value += path.value
      sums.set(`${source}>${target}`, link)
    }
  const links = [...sums.values()]
  // Sorted, the largest of a level comes first, or the smallest.
  const { sort } = model.config
  if (sort !== "none") {
    const weight = (node: string): number =>
      Math.max(
        ...(["source", "target"] as const).map((end) =>
          links.reduce((sum, l) => (l[end] === node ? sum + l.value : sum), 0),
        ),
      )
    const dir = sort === "asc" ? 1 : -1
    nodes.sort((a, b) => dir * (weight(a.name) - weight(b.name)))
  }
  return { nodes, links }
}

export function sankey(shape: Shape): EChartsCoreOption {
  const { model, fmt, colors, name } = shape
  const { nodes, links } = flow(model, name)
  const text = new Map(nodes.map((n) => [n.name, n.text]))
  const vertical = flagged(shape, "vertical")
  const values = flagged(shape, "values")
  return {
    ...shape.common,
    tooltip: pointed(
      shape,
      (p: {
        dataType: string
        value: unknown
        data: { text?: string; source: string; target: string }
      }) => {
        const label =
          p.dataType === "edge"
            ? `${text.get(p.data.source) as string} → ${text.get(p.data.target) as string}`
            : (p.data.text as string)
        return `${escaped(label)}: <b>${fmt(p.value)}</b>`
      },
    ),
    series: [
      {
        id: "flows",
        type: "sankey",
        orient: vertical ? "vertical" : "horizontal",
        left: 8,
        right: vertical ? 8 : 120,
        top: 8,
        bottom: vertical ? 32 : 8,
        nodeAlign: flagged(shape, "alignLeft") ? "left" : "justify",
        draggable: flagged(shape, "draggable"),
        // Left alone, the layout would move the nodes away from the order they are given in.
        layoutIterations: 0,
        emphasis: { focus: "adjacency" },
        lineStyle: {
          color: flagged(shape, "gradient") ? "gradient" : "source",
          opacity: 0.35,
          curveness: 0.5,
        },
        label: {
          color: colors.text,
          position: vertical ? "bottom" : "right",
          formatter: (p: { name: string; value: number }) =>
            values ? `${text.get(p.name) as string} ${fmt(p.value)}` : (text.get(p.name) as string),
        },
        data: nodes,
        links,
      },
    ],
  }
}

/** A node of a sunburst or a sankey, as the keyboard and screen readers meet it. */
export interface LevelMark {
  id: string
  key: string
  field: string
  level: number
  parent?: string
  /** What names it: for a ring, the rings inside it too; for a flow, its level too. */
  name: string
  value: number
  /** Where the drawing keeps it. */
  dataIndex: number
}

export function levelMarks(model: ChartModel, name: Shape["name"]): LevelMark[] {
  if (model.config.type === "sankey") {
    const marks = flow(model, name).nodes.map((node, dataIndex) => {
      const depth = model.levels.findIndex((l) => l.field === node.field)
      return {
        id: node.name,
        key: node.key,
        field: node.field,
        level: depth,
        name: depth ? `${model.levels[depth]?.label} ${node.text}` : node.text,
        value: model.paths.reduce((n, p) => (p.keys[depth] === node.key ? n + p.value : n), 0),
        dataIndex,
      }
    })
    return marks.sort((a, b) => a.level - b.level)
  }
  // A sunburst numbers its tree from the root, each ring before the ones outside it.
  const marks: LevelMark[] = []
  const walk = (rings: Branch[], keys: string[], names: string[]): void => {
    for (const ring of rings) {
      const path = [...keys, ring.key]
      const said = [...names, ring.name]
      marks.push({
        id: JSON.stringify(path),
        key: ring.key,
        field: ring.field,
        level: keys.length,
        ...(keys.length ? { parent: JSON.stringify(keys) } : {}),
        name: said.join(", "),
        value: ring.value,
        dataIndex: marks.length + 1,
      })
      walk(ring.children ?? [], path, said)
    }
  }
  walk(branches(model, name), [], [])
  return marks
}

/** The drawings whose marks are nodes on levels. */
export const hasLevels = ({ config }: ChartModel): boolean =>
  config.type === "sunburst" || config.type === "sankey"

const month = (locale: string, i: number): string =>
  dateFormat(locale, { month: "short", timeZone: "UTC" }).format(Date.UTC(2026, i, 1))
/** From Sunday, as ECharts counts them: 2026-03-01 is one. */
const weekday = (locale: string, i: number): string =>
  dateFormat(locale, { weekday: "narrow", timeZone: "UTC" }).format(Date.UTC(2026, 2, 1 + i))

export const years = (model: ChartModel): string[] => [
  ...new Set(model.categories.map((c) => c.key.slice(0, 4))),
]

/** The side of a day's square. */
const DAY = 18

export function calendarHeight(model: ChartModel): number {
  if (model.config.flags.includes("vertical")) return 54 * DAY + 40
  return years(model).length * (7 * DAY + 56)
}

export function calendar(shape: Shape): EChartsCoreOption {
  const { model, locale, colors, fmt } = shape
  const vertical = flagged(shape, "vertical")
  const { values } = model.series[0] as ChartModel["series"][number]
  const max = Math.max(1, ...values)
  const all = years(model)
  return {
    ...shape.common,
    tooltip: pointed(
      shape,
      (p: { value: [string, number] }) => `${escaped(p.value[0])}: <b>${fmt(p.value[1])}</b>`,
    ),
    visualMap: { show: false, min: 0, max, inRange: { color: shape.scale.heat } },
    calendar: all.map((year, i) => ({
      range: year,
      orient: vertical ? "vertical" : "horizontal",
      ...(vertical
        ? { left: 48 + i * (7 * DAY + 64), top: 32, cellSize: [DAY, DAY] }
        : { left: 56, right: 8, top: 28 + i * (7 * DAY + 56), cellSize: ["auto", DAY] }),
      itemStyle: { color: "transparent", borderColor: colors.grid, borderWidth: 1 },
      splitLine: { lineStyle: { color: colors.muted } },
      yearLabel: { color: colors.muted, margin: 36 },
      monthLabel: {
        color: colors.muted,
        nameMap: Array.from({ length: 12 }, (_, m) => month(locale, m)),
      },
      dayLabel: {
        color: colors.muted,
        firstDay: flagged(shape, "monday") ? 1 : 0,
        nameMap: Array.from({ length: 7 }, (_, d) => weekday(locale, d)),
      },
    })),
    series: all.map((year, calendarIndex) => ({
      id: `days:${year}`,
      type: "heatmap",
      coordinateSystem: "calendar",
      calendarIndex,
      label: {
        show: flagged(shape, "values"),
        ...onColor,
        fontSize: 9,
        formatter: (p: { value: [string, number] }) => fmt(p.value[1]),
      },
      data: model.categories.flatMap((c, i) =>
        c.key.startsWith(year) ? [{ value: [c.key, values[i]], key: c.key }] : [],
      ),
    })),
  }
}

export function radar(shape: Shape): EChartsCoreOption {
  const { model, fmt, colors, name, focused } = shape
  const common = Math.max(1, ...model.series.flatMap((s) => s.values))
  const names = model.series.map((s) => name(s.label, s.key))
  const totals = new Map(
    model.series.map((s, i) => [names[i] as string, s.values.reduce((a, b) => a + b, 0)]),
  )
  const listed = flagged(shape, "legend")
  return {
    ...shape.common,
    tooltip: pointed(shape, (p: { name: string; value: number[] }) =>
      [
        `<b>${escaped(p.name)}</b>`,
        ...model.categories.map((c, i) => `${escaped(name(c.label, c.key))}: ${fmt(p.value[i])}`),
      ].join("<br>"),
    ),
    ...(listed
      ? {
          legend: {
            bottom: 0,
            textStyle: { color: colors.text },
            ...(flagged(shape, "legendValues")
              ? { formatter: (n: string) => `${n} ${fmt(totals.get(n))}` }
              : {}),
          },
        }
      : {}),
    radar: {
      shape: flagged(shape, "circle") ? "circle" : "polygon",
      center: ["50%", listed ? "47%" : "50%"],
      radius: listed ? "68%" : "74%",
      axisName: { color: colors.muted },
      axisLine: { lineStyle: { color: colors.grid } },
      splitLine: { lineStyle: { color: colors.grid } },
      splitArea: { show: false },
      indicator: model.categories.map((c, i) => ({
        name: name(c.label, c.key),
        // Each axis to its own largest value, or all to the same one.
        max: flagged(shape, "ownScale")
          ? Math.max(1, ...model.series.map((s) => s.values[i] as number))
          : common,
        ...(focused === i ? { color: colors.text } : {}),
      })),
    },
    series: [
      {
        id: "polygons",
        type: "radar",
        label: {
          show: flagged(shape, "values"),
          color: colors.text,
          formatter: (p: { value: number }) => fmt(p.value),
        },
        data: model.series.map((s, i) => ({
          name: names[i],
          value: s.values,
          lineStyle: { color: s.color, width: 2 },
          itemStyle: { color: s.color },
          areaStyle: flagged(shape, "filled") ? { color: s.color, opacity: 0.18 } : null,
        })),
      },
    ],
  }
}

/** A dial's room, across and down. */
export const DIAL = 220

export function gaugeColumns(model: ChartModel, width: number): number {
  return Math.max(1, Math.min(model.categories.length, Math.floor(width / DIAL)))
}

export function gauge(shape: Shape): EChartsCoreOption {
  const { model, width, colors, fmt, name } = shape
  const columns = gaugeColumns(model, width)
  const rows = Math.ceil(model.categories.length / columns)
  const zones = flagged(shape, "zones")
  const values = flagged(shape, "values")
  return {
    ...shape.common,
    tooltip: pointed(shape, named(shape)),
    series: model.categories.map((c, i) => {
      const color = c.key === TOTAL_KEY ? model.series[0]?.color : c.color
      return {
        id: `dial:${c.key}`,
        type: "gauge",
        center: [
          `${(((i % columns) + 0.5) / columns) * 100}%`,
          `${((Math.floor(i / columns) + 0.52) / rows) * 100}%`,
        ],
        radius: Math.min(width / columns, DIAL) * 0.4,
        min: 0,
        max: model.target,
        progress: { show: !zones, width: 14, itemStyle: { color } },
        // Thirds of the way to the target: far, near, there.
        axisLine: {
          lineStyle: {
            width: 14,
            color: zones
              ? [
                  [1 / 3, shape.scale.zones[0]],
                  [2 / 3, shape.scale.zones[1]],
                  [1, shape.scale.zones[2]],
                ]
              : [[1, colors.grid]],
          },
        },
        // Over coloured zones, only a needle says where the value is.
        pointer: {
          show: zones || flagged(shape, "needle"),
          width: 4,
          itemStyle: { color: colors.text },
        },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        title: { color: colors.muted, offsetCenter: [0, "90%"], fontSize: 12 },
        detail: {
          show: values,
          color: colors.text,
          fontSize: 18,
          offsetCenter: [0, "55%"],
          formatter: (v: number) => `${fmt(v)} / ${fmt(model.target)}`,
        },
        data: [{ name: name(c.label, c.key), value: model.series[0]?.values[i], key: c.key }],
      }
    }),
  }
}
