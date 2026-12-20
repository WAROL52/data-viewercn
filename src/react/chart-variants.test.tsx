import { render } from "@testing-library/react"
import { type ECharts, getInstanceByDom } from "echarts/core"
import { beforeAll, expect, test, vi } from "vitest"
import { buildChartModel, chartOptions, chartVariants, variantOf } from "../model/chart.ts"
import { field } from "../model/fields.ts"
import { createTranslator } from "../model/i18n.ts"
import {
  CHART_FLAGS,
  CHART_TYPES,
  CHART_VARIANTS,
  type ChartConfig,
  type ChartFlag,
  type ChartType,
  type ChartVariant,
  parseState,
  resolveChart,
  serializeState,
} from "../model/state.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartBlock } from "./chart.tsx"
import { waffleCells } from "./chart-layout.ts"
import { chartHeight, chartOption, markKeys, targetOf } from "./chart-option.ts"

const fields = {
  status: field.select([{ value: "todo" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  due: field.date(),
}
const items = [
  { id: 1, status: "todo", team: "a", due: "2026-03-02" },
  { id: 2, status: "todo", team: "b", due: "2026-03-04" },
  { id: 3, status: "done", team: "a", due: "2026-03-04" },
]
const t = createTranslator()

beforeAll(chartReady, 90_000)

const config = (type: ChartType, variant?: ChartVariant, extra: Partial<ChartConfig> = {}) =>
  resolveChart(
    { type, x: "status", flags: ["values", "legend"], ...(variant ? { variant } : {}), ...extra },
    fields,
  )
const styled = (type: ChartType, flags: ChartFlag[], extra: Partial<ChartConfig> = {}) =>
  config(type, extra.variant, { flags: ["values", "legend", ...flags], ...extra })
const modelOf = (chart: ChartConfig) => buildChartModel(items, fields, chart)
// biome-ignore lint/suspicious/noExplicitAny: the shape of the options depends on the type
const option = (chart: ChartConfig): any =>
  chartOption({
    model: buildChartModel(items, fields, chart),
    t,
    locale: "en",
    width: 640,
    animate: false,
    font: "sans-serif",
  })

/** What an option says, without the names of its series: functions are all alike. */
const said = (o: object): string =>
  JSON.stringify(o, (key, value) =>
    key === "id" ? undefined : typeof value === "function" ? "fn" : value,
  )

/** Every type, grouped and not, its gauge by category: what decides the variants offered. */
const shapes = CHART_TYPES.flatMap((type) =>
  ["", "team"].map((group) => ({
    type,
    group,
    flags: (type === "gauge" && group ? ["byCategory"] : []) as ChartFlag[],
  })),
)
const shaped = ({ type, group, flags }: (typeof shapes)[number], variant?: ChartVariant) =>
  config(type, variant, {
    flags: ["values", "legend", ...flags],
    ...(group && chartOptions(type).group ? { group } : {}),
  })

test("every variant belongs to a type, and the usual way comes first", () => {
  const seen = new Set<string>()
  for (const shape of shapes) {
    const offered = chartVariants(shaped(shape))
    expect(offered[0]).toBe("default")
    for (const variant of offered) seen.add(variant)
  }
  expect([...seen].sort()).toEqual([...CHART_VARIANTS].sort())
})

test("some variants need one series, others several", () => {
  expect(chartVariants(config("column"))).toContain("pareto")
  expect(chartVariants(config("column", undefined, { group: "team" }))).not.toContain("pareto")
  expect(chartVariants(config("line"))).not.toContain("bump")
  expect(variantOf(config("pie", "bump"))).toBe("default")
  expect(said(option(config("pie", "bump")))).toBe(said(option(config("pie"))))
})

test("the variant and the styles go in the address", () => {
  const state = parseState({ chart: "pie", cvar: "funnel", cflags: "pill,segments" }, fields)
  expect(state.chart).toMatchObject({ variant: "funnel", flags: ["pill", "segments"] })
  expect(serializeState(state).get("cvar")).toBe("funnel")
  expect(parseState({ cvar: "default" }, fields).chart).toBeUndefined()
  expect(parseState({ cvar: "neon" }, fields).chart).toBeUndefined()
})

const variants = shapes.flatMap((shape) =>
  chartVariants(shaped(shape))
    .slice(1)
    .map((variant) => ({ ...shape, variant })),
)

test.each(variants)(
  "$type as $variant ($group) is drawn, each mark having its place",
  ({ variant, ...shape }) => {
    // Every style at once: none may break a variant.
    const usual = shaped(shape, variant)
    const chart = { ...usual, flags: [...new Set([...usual.flags, ...CHART_FLAGS])] }
    const model = modelOf(chart)
    const marks = markKeys(model)
    for (let i = 0; i < marks.length; i++)
      expect(targetOf(model, i).dataIndex.every((n) => n >= 0)).toBe(true)
    expect(said(option(usual))).not.toBe(said(option(shaped(shape))) + "cumulative")
    const { container } = render(
      <ChartBlock items={items} fields={fields} config={chart} t={t} locale="en" />,
    )
    expect(container.querySelector('[data-slot="chart-drawing"] svg')).toBeTruthy()
  },
)

test("running totals are what the data table and the marks say", () => {
  const model = modelOf(config("column", "cumulative"))
  expect(model.series[0]?.values).toEqual([2, 3])
  expect(model.total).toBe(3)
  const stacked = styled("stacked-column", ["percent"], { group: "team", variant: "cumulative" })
  expect(modelOf(stacked).series[0]?.values).toEqual([1, 2])
})

test("what the variants draw", () => {
  const fall = option(config("column", "waterfall"))
  expect(fall.series[0].data).toEqual([0, 2])
  expect(targetOf(modelOf(config("column", "waterfall")), 1).seriesIndex).toBe(1)
  const pareto = option(config("column", "pareto"))
  expect(pareto.series[1].data).toEqual([2, 3])
  expect(pareto.series[1].label.formatter({ value: 3 })).toBe("100%")
  const round = option(config("bar", "polar"))
  expect(round.angleAxis.type).toBe("value")
  expect(option(config("column", "polar")).angleAxis.type).toBe("category")
  const small = option(config("bar", "multiples", { group: "team" }))
  expect(small.grid).toHaveLength(2)
  expect(small.title.map((title: { text: string }) => title.text)).toEqual(["a", "b"])
  const radars = option(config("radar", "multiples", { group: "team" }))
  expect(radars.radar).toHaveLength(2)
  const bump = option(config("line", "bump", { group: "team" }))
  expect(bump.series.map((s: { data: number[] }) => s.data)).toEqual([
    [1, 1],
    [2, 2],
  ])
  expect(bump.yAxis.axisLabel.formatter(1)).toBe("#1")
  const river = option(config("area", "stream", { group: "team" }))
  expect(river.series[0].data).toEqual([0, 0.5])
  expect(option(config("pie", "funnel")).series[0].type).toBe("funnel")
  const squares = option(config("pie", "waffle"))
  expect(squares.series.map((s: { data: unknown[] }) => s.data.length)).toEqual([67, 33])
  expect(squares.tooltip.formatter({ seriesIndex: 0, seriesName: "todo" })).toContain("<b>2</b>")
  expect(waffleCells(buildChartModel([], fields, config("pie")))).toEqual([])
  const bubbles = option(config("heatmap", "bubbles", { group: "team" })).series[0]
  expect(bubbles.symbolSize([0, 0, 0])).toBe(0)
  expect(bubbles.symbolSize([0, 0, 2])).toBeGreaterThan(bubbles.symbolSize([0, 0, 1]))
  expect(option(config("calendar", "bubbles")).series[0].symbolSize(["2026-03-04", 2])).toBe(20)
  const sums = option(config("heatmap", "totals", { group: "team" }))
  expect([sums.series[1].data, sums.series[2].data]).toEqual([
    [2, 1],
    [2, 1],
  ])
  expect(sums.series[1].label.formatter({ value: 2 })).toBe("2")
  const branches = option(config("sunburst", "tree", { group: "team" })).series[0]
  expect(branches.data[0].children).toHaveLength(2)
  expect(branches.label.formatter({ name: "todo", value: 2 })).toBe("todo 2")
  expect(option(config("treemap", "radialTree")).series[0].layout).toBe("radial")
  expect(option(config("sankey", "chord")).series[0].type).toBe("chord")
  const calendar = option(config("calendar", "months")).calendar
  expect(calendar.map((c: { range: string }) => c.range)).toEqual(["2026-03"])
  const half = option(styled("pie", ["donut", "centerTotal"], { variant: "half" }))
  expect(half.series[0].radius[0]).toBe("55%")
  expect(half.title.top).toBe("68%")
  // Without a legend, the drawing takes its room.
  const bare = (variant: ChartVariant) => option(config("pie", variant, { flags: ["values"] }))
  expect(bare("funnel").series[0].bottom).toBe(8)
  expect(bare("waffle").legend).toBeUndefined()
  const bullet = option(config("gauge", "bullet"))
  expect(bullet.series[0].label.formatter({ value: 3 })).toBe("3")
  expect(bullet.series[0].markLine.label.formatter()).toBe("5")
  const nested = option(styled("gauge", ["byCategory"], { variant: "rings" })).series[0]
  expect(nested.data.map((d: { name: string }) => d.name)).toEqual(["todo  2", "done  1"])
  expect(chartHeight(modelOf(config("column", "polar")))).toBe(420)
  expect(chartHeight(modelOf(config("pie", "waffle")))).toBe(320)
})

test("what the styles do", () => {
  const bars = option(styled("column", ["background", "pill", "gradient", "segments"]))
  expect(bars.series[0]).toMatchObject({ showBackground: true })
  expect(bars.series[0].itemStyle.borderRadius).toBe(24)
  expect(bars.series[0].itemStyle.color.colorStops).toHaveLength(2)
  expect(bars.series[0].itemStyle.decal.dashArrayY).toEqual([2, 5])
  expect(bars.backgroundColor).toBe("transparent")
  expect(option(styled("pie", ["background"])).backgroundColor).not.toBe("transparent")
  const line = option(
    styled("line", ["background", "smooth", "step", "segments", "endLabels", "gradient"]),
  )
  expect(line.series[0]).toMatchObject({ smooth: true, step: "middle" })
  expect(line.series[0].lineStyle.type).toBe("dashed")
  expect(line.series[0].areaStyle.opacity).toBe(0.45)
  expect(line.xAxis[0].splitArea.show).toBe(true)
  expect(line.legend).toBeUndefined()
  const lying = option(styled("bar", ["gradient"]))
  expect(lying.series[0].itemStyle.color.y2).toBe(0)
  const radar = option(styled("radar", ["background", "dots", "gradient"]))
  expect(radar.radar.splitArea.show).toBe(true)
  expect(radar.series[0].symbolSize).toBe(11)
  expect(option(styled("heatmap", ["warm"])).visualMap.inRange.color[0]).toBe("#fde6c8")
  expect(option(styled("calendar", ["green"])).visualMap.inRange.color[0]).toBe("#9be9a8")
  const rings = option(styled("sunburst", ["faded", "outside"], { group: "team" })).series[0]
  expect(rings.data[0].itemStyle.opacity).toBe(1)
  expect(rings.data[0].children[0].itemStyle.opacity).toBeLessThan(1)
  expect(rings.levels.at(-1).label.position).toBe("outside")
  const flows = option(styled("sankey", ["straight", "thick"])).series[0]
  expect([flows.lineStyle.curveness, flows.nodeWidth]).toEqual([0, 48])
  const dial = option(styled("gauge", ["speed", "gradient"])).series[0]
  expect(dial.axisLabel.formatter(1.4)).toBe("1")
  const cut = option(styled("gauge", ["segments"])).series
  expect(cut).toHaveLength(2)
  expect(cut[1].splitLine.length).toBe(cut[0].axisLine.lineStyle.width)
  expect(option(styled("pie", ["inside"])).series[0].label.position).toBe("inside")
  // A style the type doesn't offer changes nothing.
  expect(said(option(styled("column", ["dots"])))).toBe(said(option(config("column"))))
})

test.each([
  ["column", "polar", ""],
  ["column", "multiples", "team"],
  ["radar", "multiples", "team"],
] as const)("in a %s as %s, pressing selects a category", (type, variant, group) => {
  const onSelect = vi.fn()
  const { unmount } = render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config(type, variant, group ? { group } : {})}
      t={t}
      locale="en"
      onSelect={onSelect}
    />,
  )
  const drawn = getInstanceByDom(
    document.querySelector('[data-slot="chart-drawing"]') as HTMLElement,
  ) as ECharts
  if (variant === "polar")
    (drawn as unknown as { trigger: (n: string, e: object) => void }).trigger("click", {
      dataIndex: 1,
    })
  else {
    const at =
      type === "radar"
        ? { offsetX: 480, offsetY: 90 }
        : { offsetX: drawn.convertToPixel({ xAxisIndex: 1 }, 1) as number, offsetY: 90 }
    drawn.getZr().trigger("click", at as never)
    drawn.getZr().trigger("click", { offsetX: 1, offsetY: 4000 } as never)
  }
  expect(onSelect.mock.calls).toEqual([[type === "radar" ? "todo" : "done"]])
  unmount()
})
