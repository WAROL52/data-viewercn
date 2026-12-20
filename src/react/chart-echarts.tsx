"use client"

/**
 * The drawing of a chart, by ECharts (ADR 0010). The marks of the `chart` primitive carry the keyboard,
 * the names and the agent interface; focusing one shows it in the drawing.
 */
import { createParts } from "@ui-sdk/react/primitive"
import { BarChart, LineChart, PieChart } from "echarts/charts"
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components"
import { type ECharts, init, use } from "echarts/core"
import { LabelLayout } from "echarts/features"
import { SVGRenderer } from "echarts/renderers"
import { type ReactNode, useCallback, useEffect, useState } from "react"
import { chart } from "../core/chart/chart.ts"
import type { ChartModel } from "../model/chart.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"
import { chartHeight, chartOption, markKeys, nameOf } from "./chart-option.ts"

use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  LabelLayout,
  SVGRenderer,
])

const parts = createParts(chart, { root: "div", mark: "span" })

/** The drawing's width before it is measured. */
const WIDTH = 640

/** The width the drawing has, so that its text keeps its size. */
function useWidth(): [number, (node: Element | null) => () => void] {
  const [width, setWidth] = useState(WIDTH)
  const ref = useCallback((node: Element | null) => {
    // React calls a ref that returns its cleanup with an element only.
    const el = node as Element
    const resize = () => setWidth(el.getBoundingClientRect().width || WIDTH)
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [width, ref]
}

/** What screen readers hear for each mark. */
function descriptionsOf(model: ChartModel, t: Translator, locale: string): Record<string, string> {
  const fmt = (v: number): string => formatNumber(v, locale)
  if (model.config.type === "pie")
    return Object.fromEntries(
      model.slices.map((s) => [
        s.key,
        `${nameOf(t, s.label, s.key)}: ${fmt(s.value)} (${fmt(s.percent)}%)`,
      ]),
    )
  const many = model.series.length > 1
  return Object.fromEntries(
    model.categories.map((c, i) => {
      const values = model.series.map((s) => {
        const value = fmt(s.values[i] as number)
        return many ? `${nameOf(t, s.label, s.key)} ${value}` : value
      })
      return [c.key, `${nameOf(t, c.label, c.key)}: ${values.join(", ")}`]
    }),
  )
}

/** The drawing as markup, for the server and the first paint. */
function still(option: object, height: number): string {
  const drawing = init(null, null, { renderer: "svg", ssr: true, width: WIDTH, height })
  drawing.setOption({ ...option, animation: false })
  const svg = drawing.renderToSVGString()
  drawing.dispose()
  return svg
}

export interface ChartGraphicProps {
  model: ChartModel
  t: Translator
  locale: string
  onSelect: (key: string) => void
}

export function ChartGraphic({ model, t, locale, onSelect }: ChartGraphicProps): ReactNode {
  const [width, measure] = useWidth()
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [drawing, setDrawing] = useState<ECharts>()
  const height = chartHeight(model)
  const keys = markKeys(model)
  const descriptions = descriptionsOf(model, t, locale)
  const { type } = model.config

  useEffect(() => {
    if (!host) return
    const made = init(host, null, { renderer: "svg", width: WIDTH, height: 1 })
    setDrawing(made)
    return () => made.dispose()
  }, [host])

  useEffect(() => {
    if (!drawing) return
    // Movement is for those who haven't asked for less.
    const animate = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === false
    drawing.resize({ width, height })
    drawing.setOption(
      chartOption({
        model,
        t,
        locale,
        width,
        animate,
        font: getComputedStyle(drawing.getDom()).fontFamily,
      }),
      { notMerge: true },
    )
    // What was pointed at before the change would otherwise stay enlarged.
    drawing.dispatchAction({ type: "downplay" })
  }, [drawing, model, t, locale, width, height])

  useEffect(() => {
    if (!drawing) return
    if (type === "pie") {
      drawing.on("click", (e) => onSelect(markKeys(model)[e.dataIndex as number] as string))
      return () => {
        drawing.off("click")
      }
    }
    // Anywhere in a category's band counts, not only its bar or point.
    const press = (e: { offsetX: number; offsetY: number }) => {
      const at = [e.offsetX, e.offsetY]
      if (!drawing.containPixel({ gridIndex: 0 }, at)) return
      const data = drawing.convertFromPixel({ gridIndex: 0 }, at)
      const index = data[type === "bar" || type === "stacked-bar" ? 1 : 0] as number
      onSelect(markKeys(model)[index] as string)
    }
    drawing.getZr().on("click", press)
    return () => {
      drawing.getZr()?.off("click", press)
    }
  }, [drawing, model, type, onSelect])

  const show = (dataIndex: number) => {
    drawing?.dispatchAction({ type: "highlight", dataIndex })
    drawing?.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex })
  }
  const hide = (dataIndex: number) => {
    drawing?.dispatchAction({ type: "downplay", dataIndex })
    drawing?.dispatchAction({ type: "hideTip" })
  }

  return (
    <parts.Root
      descriptions={descriptions}
      label={t(`chart.type.${type}`)}
      onMarkSelect={(key) => onSelect(key)}
      className="dv-chart-plot"
    >
      <div ref={measure} className="dv-chart-box" style={{ height }}>
        {drawing ? null : (
          <div
            aria-hidden="true"
            suppressHydrationWarning
            // biome-ignore lint/security/noDangerouslySetInnerHtml: markup ECharts wrote, its texts escaped
            dangerouslySetInnerHTML={{
              __html: still(
                chartOption({
                  model,
                  t,
                  locale,
                  width: WIDTH,
                  animate: false,
                  font: "sans-serif",
                }),
                height,
              ),
            }}
          />
        )}
        <div ref={setHost} aria-hidden="true" data-slot="chart-drawing" />
      </div>
      <div className="dv-chart-marks">
        {keys.map((key, i) => (
          <parts.Mark key={key} value={key} onFocus={() => show(i)} onBlur={() => hide(i)}>
            {descriptions[key]}
          </parts.Mark>
        ))}
      </div>
    </parts.Root>
  )
}
