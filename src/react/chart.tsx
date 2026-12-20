"use client"

/** Chart layout (Q5, Q22, ADR 0010): the chart model, its statistics, drawing and data table. */
import { SettingsIcon } from "lucide-react"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { buildChartModel, chartOptions, OTHER_KEY } from "../model/chart.ts"
import { type Fields, fieldLabel, type Item } from "../model/fields.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"
import { type ChartConfig, resolveChart } from "../model/state.ts"
import { ChartGraphic } from "./chart-echarts.tsx"
import { nameOf } from "./chart-option.ts"
import { ChartPanel } from "./chart-panel.tsx"
import { useViewer } from "./viewer.tsx"

const statText = (id: string, v: number, locale: string): string =>
  id === "topShare" ? `${formatNumber(v, locale)}%` : formatNumber(v, locale)

/** A stable handler for charts that select nothing. */
const ignore = (): void => {}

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
      <ChartGraphic model={model} t={t} locale={locale} onSelect={props.onSelect ?? ignore} />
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

export function ChartView(): ReactNode {
  const { fields, state, result, t, locale, api } = useViewer()
  const config = useMemo(() => resolveChart(state.chart, fields), [state.chart, fields])
  const [configuring, setConfiguring] = useState(false)
  const select = useCallback(
    (key: string) => void (key === OTHER_KEY ? api.setSlice("") : api.setSlice(config.x, key)),
    [api, config.x],
  )
  const nameOfField = (key: string): string => fieldLabel(key, fields[key])
  const measured = config.y.field
    ? t("chart.aggOf", { agg: t(`agg.${config.y.op}`), field: nameOfField(config.y.field) })
    : t("chart.countItems")
  // A pie has no grouping.
  const group = chartOptions(config.type).group ? config.group : undefined
  return (
    <Collapsible
      open={configuring}
      onOpenChange={(open) => setConfiguring(open)}
      className="dv-chart-layout"
    >
      <div className="dv-chart-main">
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
          <CollapsibleTrigger render={<Button variant="outline" />}>
            <SettingsIcon aria-hidden="true" />
            {t("chart.configure")}
          </CollapsibleTrigger>
        </div>
        <ChartBlock
          items={result.items}
          fields={fields}
          config={config}
          t={t}
          locale={locale}
          // "Other" stands for several values, which a slice can't hold: it clears the slice.
          onSelect={select}
        />
      </div>
      <CollapsibleContent className="dv-chart-side">
        <ChartPanel config={config} onClose={() => setConfiguring(false)} />
      </CollapsibleContent>
    </Collapsible>
  )
}
