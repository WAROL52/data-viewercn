import { render } from "@testing-library/react"
import { type ECharts, getInstanceByDom } from "echarts/core"
import { beforeAll, expect, test, vi } from "vitest"
import { buildChartModel, chartVariants, variantOf } from "../model/chart.ts"
import { field } from "../model/fields.ts"
import { createTranslator } from "../model/i18n.ts"
import {
  CHART_TYPES,
  CHART_VARIANTS,
  type ChartConfig,
  type ChartType,
  type ChartVariant,
  parseState,
  resolveChart,
  serializeState,
} from "../model/state.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartBlock } from "./chart.tsx"
import { chartHeight, chartOption, targetOf } from "./chart-option.ts"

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

test("every type starts from its usual look, and every look belongs to a type", () => {
  const seen = new Set<string>()
  for (const type of CHART_TYPES) {
    const looks = chartVariants(config(type))
    expect(looks[0]).toBe("default")
    for (const look of looks) seen.add(look)
  }
  expect([...seen].sort()).toEqual([...CHART_VARIANTS].sort())
})

test("a look the type doesn't have is left aside", () => {
  expect(variantOf(config("pie", "smooth"))).toBe("default")
  expect(chartVariants(config("column", undefined, { group: "team" }))).not.toContain("waterfall")
  expect(said(option(config("pie", "smooth")))).toBe(said(option(config("pie"))))
})

test("the variant goes in the address", () => {
  const state = parseState({ chart: "pie", cvar: "rose" }, fields)
  expect(state.chart?.variant).toBe("rose")
  expect(serializeState(state).get("cvar")).toBe("rose")
  expect(parseState({ cvar: "default" }, fields).chart).toBeUndefined()
  expect(parseState({ cvar: "neon" }, fields).chart).toBeUndefined()
})

test.each(
  CHART_TYPES.flatMap((type) =>
    chartVariants(config(type))
      .slice(1)
      .flatMap((look) => [
        [type, look, ""],
        ...(look === "waterfall" ? [] : [[type, look, "team"]]),
      ]),
  ) as [ChartType, ChartVariant, string][],
)("%s as %s (%s) draws something else than usual", (type, look, group) => {
  const chart = config(type, look, group ? { group } : {})
  const changed = option(chart)
  expect(said(changed)).not.toBe(said(option({ ...chart, variant: "default" })))
  for (const series of changed.series) expect(series.id.endsWith(`:${look}`)).toBe(true)
  const { container } = render(
    <ChartBlock items={items} fields={fields} config={chart} t={t} locale="en" />,
  )
  expect(container.querySelector('[data-slot="chart-drawing"] svg')).toBeTruthy()
})

test("what the looks do", () => {
  const fall = option(config("column", "waterfall"))
  expect(fall.series[0].data).toEqual([0, 2])
  const model = buildChartModel(items, fields, config("column", "waterfall"))
  expect(targetOf(model, 1)).toEqual({ seriesIndex: 1, dataIndex: [1] })
  const round = option(config("bar", "polar"))
  expect(round.angleAxis.type).toBe("value")
  expect(round.radiusAxis.type).toBe("category")
  expect(option(config("column", "polar")).angleAxis.type).toBe("category")
  expect(chartHeight(buildChartModel(items, fields, config("column", "polar")))).toBe(420)
  expect(option(config("line", "endLabels")).legend).toBeUndefined()
  const bubbles = option(config("heatmap", "bubbles", { group: "team" })).series[0]
  expect(bubbles.symbolSize([0, 0, 0])).toBe(0)
  expect(bubbles.symbolSize([0, 0, 2])).toBeGreaterThan(bubbles.symbolSize([0, 0, 1]))
  expect(option(config("calendar", "bubbles")).series[0].symbolSize(["2026-03-04", 2])).toBe(20)
  const half = option(config("pie", "half", { flags: ["donut", "centerTotal"] }))
  expect(half.series[0].radius[0]).toBe("55%")
  expect(half.title.top).toBe("68%")
  const speed = option(config("gauge", "speed", { flags: ["values"] })).series[0]
  expect(speed.axisLabel.formatter(1.4)).toBe("1")
  const faded = option(config("sunburst", "faded", { group: "team" })).series[0].data
  expect(faded[0].itemStyle.opacity).toBe(1)
  expect(faded[0].children[0].itemStyle.opacity).toBeLessThan(1)
})

test("round a centre, pressing a bar selects its category", () => {
  const onSelect = vi.fn()
  const { unmount } = render(
    <ChartBlock
      items={items}
      fields={fields}
      config={config("column", "polar")}
      t={t}
      locale="en"
      onSelect={onSelect}
    />,
  )
  const drawn = getInstanceByDom(
    document.querySelector('[data-slot="chart-drawing"]') as HTMLElement,
  ) as ECharts
  ;(drawn as unknown as { trigger: (n: string, e: object) => void }).trigger("click", {
    dataIndex: 1,
  })
  expect(onSelect).toHaveBeenCalledWith("done")
  unmount()
})
