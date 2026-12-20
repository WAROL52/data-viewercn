"use client"

/** Chart layout (Q5, Q22, ADR 0010): the chart model, its statistics, drawing and data table. */
import type { EChartsCoreOption } from "echarts/core"
import { XIcon } from "lucide-react"
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef } from "react"
import { Button } from "@/components/ui/button"
import { buildChartModel, type ChartModel, chartOptions, OTHER_KEY } from "../model/chart.ts"
import { type Fields, fieldLabel, type Item, optionLabel } from "../model/fields.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"
import { type ChartConfig, resolveChart } from "../model/state.ts"
import { ChartGraphic } from "./chart-echarts.tsx"
import { exportChart } from "./chart-export.ts"
import { ChartMenu } from "./chart-menu.tsx"
import { nameOf } from "./chart-option.ts"
import { useViewer } from "./viewer.tsx"

const statText = (id: string, v: number, locale: string): string =>
  id === "topShare" ? `${formatNumber(v, locale)}%` : formatNumber(v, locale)

/** A stable handler for charts that select nothing. */
const ignore = (): void => {}

/** Changes what ECharts is given: all of its options are open to the developer. */
export type ChartCustomize = (option: EChartsCoreOption, model: ChartModel) => EChartsCoreOption

/** Provide a function here to have the last word on every chart below (ADR 0010). */
export const ChartOptionsContext = createContext<ChartCustomize>((option) => option)

/** The graphic with its statistics, legend and data table, for one set of items. */
export function ChartBlock(props: {
  items: Item[]
  fields: Fields
  config: ChartConfig
  t: Translator
  locale: string
  onSelect?: (key: string) => void
}): ReactNode {
  const { config, t, locale, items, fields } = props
  const model = useMemo(() => {
    const built = buildChartModel(items, fields, config)
    // Without a grouping, the one series is named after what it measures.
    return config.group
      ? built
      : { ...built, series: built.series.map((s) => ({ ...s, label: t(`agg.${config.y.op}`) })) }
  }, [items, fields, config, t])
  const flags = config.flags
  const customize = useContext(ChartOptionsContext)
  if (items.length === 0) return <p className="dv-empty">{t("chart.empty")}</p>
  return (
    <figure className="dv-chart">
      {model.stats.length ? (
        <dl className="dv-stats">
          {model.stats.map((s) => (
            <div key={s.id} className="dv-stat">
              <dt>{t(`chart.stat.${s.id}`)}</dt>
              <dd>{statText(s.id, s.value, locale)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <ChartGraphic
        model={model}
        t={t}
        locale={locale}
        onSelect={props.onSelect ?? ignore}
        customize={customize}
      />
      {flags.includes("dataTable") ? (
        <table className="dv-data">
          <thead>
            <tr>
              <th />
              {model.series.map((s) => (
                <th key={s.key}>{nameOf(t, s.label, s.key)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.categories.map((c, i) => (
              <tr key={c.key}>
                <th>{nameOf(t, c.label, c.key)}</th>
                {model.series.map((s) => (
                  <td key={s.key}>{formatNumber(s.values[i] as number, locale)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </figure>
  )
}

/** A filter the chart set, and the slicing it replaced. */
type Before =
  | { slice: string | undefined; sliceValue: string | undefined; field: string; value: string }
  | undefined

export function ChartView(): ReactNode {
  const { fields, state, result, t, locale, api } = useViewer()
  const config = useMemo(() => resolveChart(state.chart, fields), [state.chart, fields])
  // The slicing as it was before the chart filtered, to give it back.
  const before = useRef<Before>(undefined)
  const { slice, sliceValue } = state
  const unslice = useCallback((): void => {
    const was = before.current
    // Changed since from the slice panel: that choice stays, only its value goes.
    if (was && was.field === slice && was.value === sliceValue)
      api.setSlice(was.slice ?? "", was.sliceValue)
    else api.setSlice(slice as string)
  }, [api, slice, sliceValue])
  const select = useCallback(
    (key: string): void => {
      // "Other" stands for several values, which a slice can't hold: it clears the slice.
      if (key === OTHER_KEY) {
        api.setSlice("")
        return
      }
      if (slice === config.x && sliceValue === key) {
        unslice()
        return
      }
      // A filtered chart shows that one category only: what is there now is what to give back.
      before.current = { slice, sliceValue, field: config.x, value: key }
      api.setSlice(config.x, key)
    },
    [api, config.x, slice, sliceValue, unslice],
  )
  const plot = useRef<HTMLDivElement>(null)
  const filter =
    slice && sliceValue !== undefined
      ? `${fieldLabel(slice, fields[slice])}: ${sliceValue ? optionLabel(fields[slice], sliceValue) : t("common.noValue")}`
      : undefined
  const nameOfField = (key: string): string => fieldLabel(key, fields[key])
  const measured = config.y.field
    ? t("chart.aggOf", { agg: t(`agg.${config.y.op}`), field: nameOfField(config.y.field) })
    : t("chart.countItems")
  // A pie has no grouping.
  const group = chartOptions(config.type).group ? config.group : undefined
  return (
    <div ref={plot} className="dv-chart-main">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="dv-chart-title">
          {group
            ? t("chart.titleGrouped", {
                agg: measured,
                x: nameOfField(config.x),
                group: nameOfField(group),
              })
            : t("chart.title", { agg: measured, x: nameOfField(config.x) })}
        </h2>
        {filter ? (
          <Button
            variant="secondary"
            size="sm"
            className="me-auto"
            aria-label={t("toolbar.clear", { field: filter })}
            onClick={(event) => {
              unslice()
              // Pressed from the keyboard, the button goes: the focus goes back to the chart.
              if (event.detail !== 0) return
              const marks = plot.current as HTMLDivElement
              ;(marks.querySelector('[data-slot="chart-mark"]') as HTMLElement).focus()
            }}
          >
            {filter}
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
        <ChartMenu
          config={config}
          onExport={(format) => {
            // Nothing is drawn when there is nothing to chart.
            const svg = (plot.current as HTMLDivElement).querySelector<SVGSVGElement>(
              '[data-slot="chart-drawing"] svg',
            )
            if (svg) exportChart(svg, format)
          }}
        />
      </div>
      <ChartBlock
        items={result.items}
        fields={fields}
        config={config}
        t={t}
        locale={locale}
        onSelect={select}
      />
    </div>
  )
}
