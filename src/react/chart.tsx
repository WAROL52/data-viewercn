"use client"

/** Chart layout (Q5, Q22, ADR 0010): the chart model, its statistics, drawing and data table. */
import type { EChartsCoreOption } from "echarts/core"
import { XIcon } from "lucide-react"
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  buildChartModel,
  type ChartModel,
  chartOptions,
  OTHER_KEY,
  TOTAL_KEY,
} from "../model/chart.ts"
import { type Fields, fieldLabel, formatBucket, type Item, optionLabel } from "../model/fields.ts"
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
  /** The chart a server built over items it has not sent; `items` are then left aside. */
  built?: ChartModel | undefined
  fields: Fields
  config: ChartConfig
  t: Translator
  locale: string
  onSelect?: (key: string, field?: string) => void
  /** `YYYY-MM-DD`: where a burn-up ends. */
  today?: string
}): ReactNode {
  const { t, locale, items, fields, today, built: sent } = props
  // What a server built is drawn as it was asked for, until the next one is there.
  const config = sent?.config ?? props.config
  const model = useMemo(() => {
    const built =
      sent ?? buildChartModel(items, fields, config, { locale, ...(today ? { today } : {}) })
    // Without a grouping, the one series is named after what it measures.
    // A burn-up has two series of its own.
    if (built.config.type === "burnup")
      return {
        ...built,
        series: built.series.map((s) => ({
          ...s,
          label: t(`chart.burnup.${s.key as "done" | "open"}`),
        })),
      }
    if (built.config.group) return built
    const measure = t(`agg.${config.y.op}`)
    return {
      ...built,
      // A gauge of everything has no category: it is named after what it measures, too.
      categories: built.categories.map((c) => (c.key === TOTAL_KEY ? { ...c, label: measure } : c)),
      series: built.series.map((s) => ({ ...s, label: measure })),
    }
  }, [sent, items, fields, config, t, locale, today])
  const flags = config.flags
  const customize = useContext(ChartOptionsContext)
  if (model.categories.length === 0) return <p className="dv-empty">{t("chart.empty")}</p>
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
        <DataTable model={model} fields={fields} t={t} locale={locale} />
      ) : null}
    </figure>
  )
}

/** What is drawn, as a table: a row for each category, or for each way down the levels. */
function DataTable({
  model,
  fields,
  t,
  locale,
}: {
  model: ChartModel
  fields: Fields
  t: Translator
  locale: string
}): ReactNode {
  const { levels, paths } = model
  if (levels.length)
    return (
      <table className="dv-data">
        <thead>
          <tr>
            {levels.map((level) => (
              <th key={level.field}>{fieldLabel(level.field, fields[level.field])}</th>
            ))}
            <th>{t(`agg.${model.config.y.op}`)}</th>
          </tr>
        </thead>
        <tbody>
          {paths.map((path) => (
            <tr key={JSON.stringify(path.keys)}>
              {levels.map((level, depth) => {
                const key = path.keys[depth] as string
                const node = level.nodes.find((n) => n.key === key)
                return (
                  <th key={level.field} scope="row">
                    {nameOf(t, node?.label as string, key)}
                  </th>
                )
              })}
              <td>{formatNumber(path.value, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  return (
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
            <th scope="row">{nameOf(t, c.label, c.key)}</th>
            {model.series.map((s) => (
              <td key={s.key}>{formatNumber(s.values[i] as number, locale)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A filter the chart set, and the slicing it replaced. */
type Before =
  | { slice: string | undefined; sliceValue: string | undefined; field: string; value: string }
  | undefined

export function ChartView(): ReactNode {
  const { fields, state, result, t, locale, today, api, pages } = useViewer()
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
    (key: string, field: string = config.x): void => {
      // A gauge of everything stands for all the items: nothing to filter.
      // Nor does a day of a burn-up: it is not the items that start on it.
      if (key === TOTAL_KEY || config.type === "burnup") return
      // "Other" stands for several values, which a slice can't hold: it clears the slice.
      if (key === OTHER_KEY) {
        api.setSlice("")
        return
      }
      if (slice === field && sliceValue === key) {
        unslice()
        return
      }
      // A filtered chart shows that one category only: what is there now is what to give back.
      before.current = { slice, sliceValue, field, value: key }
      api.setSlice(field, key)
    },
    [api, config.type, config.x, slice, sliceValue, unslice],
  )
  const plot = useRef<HTMLDivElement>(null)
  const labelOfSlice = (value: string): string =>
    fields[slice as string]?.type === "date"
      ? formatBucket(value, locale)
      : optionLabel(fields[slice as string], value)
  const filter =
    slice && sliceValue !== undefined
      ? `${fieldLabel(slice, fields[slice])}: ${sliceValue ? labelOfSlice(sliceValue) : t("common.noValue")}`
      : undefined
  const nameOfField = (key: string): string => fieldLabel(key, fields[key])
  const measured = config.y.field
    ? t("chart.aggOf", { agg: t(`agg.${config.y.op}`), field: nameOfField(config.y.field) })
    : t("chart.countItems")
  const options = chartOptions(config.type)
  // A pie has no grouping; only some drawings have a third level.
  const groups = [
    options.group ? config.group : undefined,
    options.third ? config.third : undefined,
  ]
  const group = groups
    .filter((f): f is string => Boolean(f))
    .map(nameOfField)
    .join(", ")
  // A gauge of everything has no axis.
  const whole = config.type === "gauge" && !config.flags.includes("byCategory")
  return (
    <div ref={plot} className="dv-chart-main">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="dv-chart-title">
          {whole
            ? measured
            : config.type === "burnup"
              ? t("chart.titleBurnup", { agg: measured, x: nameOfField(config.x) })
              : group
                ? t("chart.titleGrouped", { agg: measured, x: nameOfField(config.x), group })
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
      {/* A server's chart on its way: the items there would draw a part of it only. */}
      {pages?.loading && !result.chart ? (
        <p className="dv-empty">{t("common.loading")}</p>
      ) : (
        <ChartBlock
          items={result.items}
          built={result.chart}
          fields={fields}
          config={config}
          t={t}
          locale={locale}
          today={today}
          onSelect={select}
        />
      )}
    </div>
  )
}
