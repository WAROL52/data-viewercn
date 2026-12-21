import { expect, test } from "vitest"
import { buildChartModel } from "../model/chart.ts"
import { field } from "../model/fields.ts"
import { createTranslator } from "../model/i18n.ts"
import { type ChartConfig, type ChartType, resolveChart } from "../model/state.ts"
import { chartHeight, chartOption, markKeys } from "./chart-option.ts"

const fields = {
  status: field.select([{ value: "todo", label: "To do", color: "#123456" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
}
const items = [
  { id: 1, status: "todo", team: "a" },
  { id: 2, status: "todo", team: "b" },
  { id: 3, status: "done", team: "a" },
]
const t = createTranslator()

const model = (type: ChartType, extra: Partial<ChartConfig> = {}) =>
  buildChartModel(items, fields, resolveChart({ type, x: "status", ...extra }, fields))

// biome-ignore lint/suspicious/noExplicitAny: the test reads deep into plain options
const option = (type: ChartType, extra: Partial<ChartConfig> = {}): any =>
  chartOption({
    model: model(type, extra),
    t,
    locale: "en",
    width: 640,
    animate: false,
    font: "serif",
  })

test("columns stand, bars lie from the top", () => {
  expect(option("column").xAxis.data).toEqual(["To do", "done"])
  expect(option("bar").yAxis).toMatchObject({ inverse: true, data: ["To do", "done"] })
  expect(option("column").series[0].data).toEqual([2, 1])
})

test("counts are marked in whole steps, a normalized stack up to 100", () => {
  expect(option("column").yAxis.minInterval).toBe(1)
  expect(option("stacked-column", { group: "team", flags: ["percent"] }).yAxis.max).toBe(100)
})

test("a stack says its total once, at its end", () => {
  const { series } = option("stacked-column", { group: "team", flags: ["values"] })
  expect(series.map((s: { stack: string }) => s.stack)).toEqual(["all", "all"])
  expect(series[0].label.show).toBe(false)
  expect(series[1].label.formatter({ dataIndex: 0 })).toBe("2")
  expect(series[0].itemStyle.borderRadius).toBe(0)
})

test("a legend tells several series apart, with their sums when asked", () => {
  expect(option("column", { flags: ["legend"] }).legend).toBeUndefined()
  const grouped = option("column", { group: "team", flags: ["legend"] })
  expect(grouped.legend.formatter).toBeUndefined()
  const summed = option("column", { group: "team", flags: ["legend", "legendValues"] })
  expect(summed.legend.formatter("a")).toBe("a  2")
})

test("lines and areas show their points when asked", () => {
  expect(option("line", { flags: ["points"] }).series[0]).toMatchObject({
    type: "line",
    showSymbol: true,
  })
  expect(option("area", { flags: [] }).series[0].areaStyle).toBeTruthy()
  expect(option("line").tooltip.axisPointer.type).toBe("line")
})

test("what is written on the drawing is formatted in the locale", () => {
  const column = option("column")
  expect(column.tooltip.valueFormatter(1234)).toBe("1,234")
  expect(column.yAxis.axisLabel.formatter(1234)).toBe("1,234")
  expect(column.series[0].label.formatter({ value: 1234 })).toBe("1,234")
})

test("a pie keeps the colours of its options and says the share of each slice", () => {
  const pie = option("pie", { flags: ["donut", "percentLabels", "legend", "legendValues"] })
  expect(pie.series[0].radius[0]).toBe("35%")
  expect(pie.series[0].data[0].itemStyle.color).toBe("#123456")
  expect(pie.series[0].label.formatter({ dataIndex: 0 })).toBe("66.67%")
  expect(pie.tooltip.valueFormatter(2, 0)).toBe("2 (66.67%)")
  expect(pie.legend.formatter("To do")).toBe("To do  2")
  expect(option("pie", { flags: [] }).series[0].radius[0]).toBe(0)
})

test("lying bars make room for every category", () => {
  expect(chartHeight(model("column"))).toBe(320)
  const many = Array.from({ length: 30 }, (_, i) => ({ id: i, status: `s${i}`, team: "a" }))
  const lying = buildChartModel(many, fields, resolveChart({ type: "bar", x: "status" }, fields))
  expect(chartHeight(lying)).toBe(30 * 28)
  expect(markKeys(lying)).toHaveLength(30)
})
