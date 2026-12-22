"use client"

/**
 * The drawing of a chart, by ECharts (ADR 0010). The marks of the `chart` primitive carry the keyboard,
 * the names and the agent interface; focusing one shows it in the drawing.
 */
import { createParts } from "@ui-sdk/react/primitive"
import type { ECharts, EChartsCoreOption } from "echarts/core"
import { type ReactNode, useCallback, useEffect, useState } from "react"
import { chart } from "../core/chart/chart"
import { type ChartModel, variantOf } from "../model/chart"
import { formatNumber, type Translator } from "../model/i18n"
import { PANEL } from "./chart-layout"
import { chartHeight, chartOption, markKeys, nameOf, targetOf } from "./chart-option"
import { hasLevels, levelMarks } from "./chart-shapes"
import { radarPanels, readScale } from "./chart-variants"

/**
 * ECharts is loaded apart, so that the other layouts don't carry it. Not with `lazy`: a suspended
 * chart would take its marks away until it came.
 */
type Engine = typeof import("./chart-engine")
let loaded: Engine | undefined
const load = async (): Promise<Engine> => {
  loaded = await import("./chart-engine")
  return loaded
}
// The server draws while it renders: it has the library before the first page asks.
if (typeof window === "undefined") void load()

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

export interface ChartGraphicProps {
  model: ChartModel
  t: Translator
  locale: string
  onSelect: (key: string, field?: string) => void
  /** The developer's last word on the options. */
  customize: (option: EChartsCoreOption, model: ChartModel) => EChartsCoreOption
}

export function ChartGraphic({
  model,
  t,
  locale,
  onSelect,
  customize,
}: ChartGraphicProps): ReactNode {
  const [width, measure] = useWidth()
  const [focused, setFocused] = useState<number>()
  const [engine, setEngine] = useState(() => loaded)
  useEffect(() => {
    if (!engine) void load().then(setEngine)
  }, [engine])
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [drawing, setDrawing] = useState<ECharts>()
  const height = chartHeight(model, width)
  const keys = markKeys(model)
  // A sunburst and a sankey have a mark for every node of every level.
  const nodes = hasLevels(model)
    ? levelMarks(model, (label, key) => nameOf(t, label, key))
    : undefined
  const descriptions = nodes
    ? Object.fromEntries(nodes.map((n) => [n.id, `${n.name}: ${formatNumber(n.value, locale)}`]))
    : descriptionsOf(model, t, locale)
  const tree =
    nodes &&
    Object.fromEntries(
      nodes.map((n) => [n.id, { level: n.level, ...(n.parent ? { parent: n.parent } : {}) }]),
    )
  const { type } = model.config

  useEffect(() => {
    if (!host || !engine) return
    const made = engine.init(host, null, { renderer: "svg", width: WIDTH, height: 1 })
    setDrawing(made)
    return () => made.dispose()
  }, [host, engine])

  useEffect(() => {
    if (!drawing) return
    // Movement is for those who haven't asked for less.
    const animate = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === false
    drawing.resize({ width, height })
    const option = chartOption({
      model,
      t,
      locale,
      width,
      animate,
      font: getComputedStyle(drawing.getDom()).fontFamily,
      scale: readScale(drawing.getDom()),
      focused,
    })
    // Merged rather than started again, so that a change moves from one drawing to the next.
    drawing.setOption(customize(option, model), {
      replaceMerge: [
        "series",
        "xAxis",
        "yAxis",
        "grid",
        "legend",
        "title",
        "dataZoom",
        "visualMap",
        "radar",
        "calendar",
        "polar",
        "angleAxis",
        "radiusAxis",
      ],
    })
    // What was pointed at before the change would otherwise stay enlarged.
    drawing.dispatchAction({ type: "downplay" })
  }, [drawing, model, t, locale, width, height, customize, focused])

  useEffect(() => {
    if (!drawing) return
    // These carry their category: slices, tiles, rings, nodes, days and dials.
    const variant = variantOf(model.config)
    const byMark = (mark: number) => onSelect(markKeys(model)[mark] as string)
    // A chart that leaves has let its drawing go by now: there is nothing left to take off.
    const offClick = () => {
      if (!drawing.isDisposed()) drawing.off("click")
    }
    if (variant === "polar") {
      // Round a centre there is no band to press: the bar itself.
      drawing.on("click", (e) => byMark(e.dataIndex as number))
      return offClick
    }
    if (["pie", "treemap", "sunburst", "sankey", "calendar", "gauge"].includes(type)) {
      // A sunburst that is drilled into keeps its clicks.
      if (type === "sunburst" && variant === "default" && model.config.flags.includes("drill"))
        return
      drawing.on("click", (e) => {
        // The root of a tree and a link of a flow are no category.
        const { key, field } = (e.data ?? {}) as { key?: string; field?: string }
        if (key !== undefined) onSelect(key, field)
      })
      return offClick
    }
    if (type === "radar") {
      // The category whose axis is nearest, going round from the top as the axes do.
      const around = (e: { offsetX: number; offsetY: number }) => {
        const middle = model.config.flags.includes("legend") ? 0.47 : 0.5
        const size = Math.min(drawing.getWidth(), drawing.getHeight())
        const centers =
          variant === "multiples"
            ? radarPanels(drawing.getWidth(), model.series.length)
            : [{ x: drawing.getWidth() / 2, y: drawing.getHeight() * middle }]
        const reach = variant === "multiples" ? PANEL / 2 : size / 2
        const center = centers.find((c) => Math.hypot(e.offsetX - c.x, e.offsetY - c.y) <= reach)
        if (!center) return
        const dx = e.offsetX - center.x
        const dy = e.offsetY - center.y
        const turn = (Math.atan2(-dx, -dy) / (2 * Math.PI) + 1) % 1
        byMark(Math.round(turn * model.categories.length) % model.categories.length)
      }
      drawing.getZr().on("click", around)
      return () => {
        drawing.getZr()?.off("click", around)
      }
    }
    // Anywhere in a category's band counts, not only its bar or point.
    const press = (e: { offsetX: number; offsetY: number }) => {
      const at = [e.offsetX, e.offsetY]
      const grids = variant === "multiples" ? model.series.length : 1
      for (let gridIndex = 0; gridIndex < grids; gridIndex++) {
        if (!drawing.containPixel({ gridIndex }, at)) continue
        const data = drawing.convertFromPixel({ gridIndex }, at)
        byMark(data[type === "bar" || type === "stacked-bar" ? 1 : 0] as number)
        return
      }
    }
    drawing.getZr().on("click", press)
    return () => {
      drawing.getZr()?.off("click", press)
    }
  }, [drawing, model, type, onSelect])

  const show = (mark: number) => {
    setFocused(type === "radar" ? mark : undefined)
    const { seriesIndex, dataIndex } = targetOf(model, mark)
    drawing?.dispatchAction({ type: "highlight", seriesIndex, dataIndex })
    drawing?.dispatchAction({ type: "showTip", seriesIndex, dataIndex: dataIndex[0] })
  }
  const hide = (mark: number) => {
    setFocused(undefined)
    drawing?.dispatchAction({ type: "downplay", ...targetOf(model, mark) })
    drawing?.dispatchAction({ type: "hideTip" })
  }

  return (
    <parts.Root
      descriptions={descriptions}
      label={t(`chart.type.${type}`)}
      tree={tree}
      // A flow lying down has its levels side by side.
      across={type === "sankey" && !model.config.flags.includes("vertical")}
      onMarkSelect={(mark) => {
        const node = nodes?.find((n) => n.id === mark)
        if (node) onSelect(node.key, node.field)
        else onSelect(mark)
      }}
      className="dv-chart-plot"
    >
      <div ref={measure} className="dv-chart-box" style={{ height }}>
        {drawing ? null : (
          <div
            aria-hidden="true"
            suppressHydrationWarning
            // biome-ignore lint/security/noDangerouslySetInnerHtml: markup ECharts wrote, its texts escaped
            dangerouslySetInnerHTML={{
              // Written by the server only: on the client, hydration keeps what it wrote.
              __html:
                typeof window === "undefined" && engine
                  ? engine.still(
                      customize(
                        chartOption({
                          model,
                          t,
                          locale,
                          width: WIDTH,
                          animate: false,
                          font: "sans-serif",
                        }),
                        model,
                      ),
                      WIDTH,
                      height,
                    )
                  : "",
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
