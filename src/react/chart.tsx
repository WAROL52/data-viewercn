"use client"

/** Chart layout (Q5, Q22, ADR 0003): an SVG renderer of the chart model, with marks the keyboard and agents can reach. */
import { createParts } from "@ui-sdk/react/primitive"
import { type ReactNode, useMemo } from "react"
import { chart } from "../core/chart/chart.ts"
import { buildChartModel, type ChartModel, isStacked, OTHER_KEY } from "../model/chart.ts"
import type { Fields, Item } from "../model/fields.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"
import { type ChartConfig, resolveChart } from "../model/state.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(chart, { root: "svg", mark: "g" })

const W = 600
const H = 320
const PAD = { l: 48, r: 12, t: 16, b: 40 }
const PW = W - PAD.l - PAD.r
const PH = H - PAD.t - PAD.b

function arc(cx: number, cy: number, r: number, inner: number, from: number, to: number): string {
  const p = (radius: number, a: number): string =>
    `${(cx + radius * Math.sin(a)).toFixed(2)} ${(cy - radius * Math.cos(a)).toFixed(2)}`
  const large = to - from > Math.PI ? 1 : 0
  if (to - from >= Math.PI * 2 - 1e-6)
    return `M ${p(r, 0)} A ${r} ${r} 0 1 1 ${p(r, Math.PI)} A ${r} ${r} 0 1 1 ${p(r, 0)} Z`
  const outer = `M ${p(r, from)} A ${r} ${r} 0 ${large} 1 ${p(r, to)}`
  return inner > 0
    ? `${outer} L ${p(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${p(inner, from)} Z`
    : `${outer} L ${cx} ${cy} Z`
}

const nameOf = (t: Translator, label: string, key: string): string =>
  key === OTHER_KEY ? t("chart.other") : label || t("common.noValue")

interface GraphicProps {
  model: ChartModel
  t: Translator
  locale: string
  onSelect: (key: string) => void
}

/** The marks of a model, with what screen readers hear for each. */
function marksOf(model: ChartModel, t: Translator, locale: string): Record<string, string> {
  const fmt = (v: number): string => formatNumber(v, locale)
  if (model.config.type === "pie")
    return Object.fromEntries(
      model.slices.map((s) => [
        s.key,
        `${nameOf(t, s.label, s.key)}: ${fmt(s.value)} (${fmt(s.percent)}%)`,
      ]),
    )
  return Object.fromEntries(
    model.categories.map((c, i) => [
      c.key,
      `${nameOf(t, c.label, c.key)}: ${model.series.map((s) => `${nameOf(t, s.label, s.key)} ${fmt(s.values[i] as number)}`).join(", ")}`,
    ]),
  )
}

function Graphic({ model, t, locale, onSelect }: GraphicProps): ReactNode {
  const { config } = model
  const flags = config.flags
  const fmt = (v: number): string => formatNumber(v, locale)
  const descriptions = marksOf(model, t, locale)
  const root = (children: ReactNode): ReactNode => (
    <parts.Root
      viewBox={`0 0 ${W} ${H}`}
      descriptions={descriptions}
      label={t(`chart.type.${config.type}`)}
      onMarkSelect={(key) => onSelect(key)}
      className="dv-chart-svg"
    >
      {children}
    </parts.Root>
  )
  if (config.type === "pie") {
    const total = model.slices.reduce((s, x) => s + x.value, 0)
    let angle = 0
    return root(
      model.slices.map((s) => {
        const from = angle
        angle += total > 0 ? (s.value / total) * Math.PI * 2 : 0
        const mid = (from + angle) / 2
        return (
          <parts.Mark key={s.key} value={s.key}>
            <path
              d={arc(W / 2, H / 2, 120, flags.includes("donut") ? 60 : 0, from, angle)}
              fill={s.color}
            />
            {flags.includes("percentLabels") && s.value > 0 ? (
              <text
                x={W / 2 + 90 * Math.sin(mid)}
                y={H / 2 - 90 * Math.cos(mid)}
                textAnchor="middle"
                fontSize={12}
              >
                {fmt(s.percent)}%
              </text>
            ) : null}
          </parts.Mark>
        )
      }),
    )
  }
  const n = Math.max(1, model.categories.length)
  const max = model.max || 1
  const horizontal = config.type === "bar" || config.type === "stacked-bar"
  const stacked = isStacked(config.type)
  const band = (horizontal ? PH : PW) / n
  const axes = (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: SVG decoration, nothing inside is focusable
    <g aria-hidden="true" stroke="currentColor" opacity={0.4}>
      <line x1={PAD.l} y1={PAD.t} x2={PAD.l} y2={PAD.t + PH} />
      <line x1={PAD.l} y1={PAD.t + PH} x2={PAD.l + PW} y2={PAD.t + PH} />
    </g>
  )
  const categoryLabel = (i: number, text: string): ReactNode =>
    horizontal ? (
      <text x={PAD.l - 6} y={PAD.t + band * (i + 0.5) + 4} textAnchor="end" fontSize={11}>
        {text}
      </text>
    ) : (
      <text x={PAD.l + band * (i + 0.5)} y={H - 16} textAnchor="middle" fontSize={11}>
        {text}
      </text>
    )
  if (config.type === "line" || config.type === "area") {
    const point = (i: number, v: number): [number, number] => [
      PAD.l + band * (i + 0.5),
      PAD.t + PH * (1 - v / max),
    ]
    return root(
      <>
        {axes}
        {model.series.map((s) => {
          const pts = s.values.map((v, i) => point(i, v))
          const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
          const first = pts[0]
          const last = pts[pts.length - 1]
          return (
            // biome-ignore lint/a11y/noAriaHiddenOnFocusable: SVG decoration, nothing inside is focusable
            <g key={s.key} aria-hidden="true">
              {config.type === "area" && first && last ? (
                <polygon
                  points={`${first[0]},${PAD.t + PH} ${line} ${last[0]},${PAD.t + PH}`}
                  fill={s.color}
                  opacity={0.35}
                />
              ) : null}
              <polyline points={line} fill="none" stroke={s.color} strokeWidth={2} />
              {pts.map(([x, y], i) => (
                <g key={model.categories[i]?.key}>
                  {flags.includes("points") ? (
                    <circle cx={x} cy={y} r={3.5} fill={s.color} />
                  ) : null}
                  {flags.includes("values") ? (
                    <text x={x} y={y - 6} textAnchor="middle" fontSize={10}>
                      {fmt(s.values[i] as number)}
                    </text>
                  ) : null}
                </g>
              ))}
            </g>
          )
        })}
        {model.categories.map((c, i) => (
          <parts.Mark key={c.key} value={c.key}>
            <rect x={PAD.l + band * i} y={PAD.t} width={band} height={PH} fill="transparent" />
            {categoryLabel(i, nameOf(t, c.label, c.key))}
          </parts.Mark>
        ))}
      </>,
    )
  }
  const groupW = (band * 0.8) / (stacked ? 1 : model.series.length)
  return root(
    <>
      {axes}
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: SVG decoration, nothing inside is focusable */}
      <text aria-hidden="true" x={PAD.l - 6} y={PAD.t + 10} textAnchor="end" fontSize={11}>
        {fmt(model.max)}
      </text>
      {model.categories.map((c, i) => {
        let offset = 0
        return (
          <parts.Mark key={c.key} value={c.key}>
            {model.series.map((s, si) => {
              const v = s.values[i] as number
              const len = (v / max) * (horizontal ? PW : PH)
              const along = band * i + band * 0.1 + (stacked ? 0 : groupW * si)
              const x = horizontal ? PAD.l + offset : PAD.l + along
              const y = horizontal ? PAD.t + along : PAD.t + PH - len - offset
              if (stacked) offset += len
              return (
                <g key={s.key}>
                  <rect
                    x={x}
                    y={y}
                    width={horizontal ? len : groupW}
                    height={horizontal ? groupW : len}
                    fill={s.color}
                  />
                  {flags.includes("values") && v > 0 ? (
                    <text
                      x={horizontal ? x + len + 4 : x + groupW / 2}
                      y={horizontal ? y + groupW / 2 + 4 : y - 4}
                      textAnchor={horizontal ? "start" : "middle"}
                      fontSize={10}
                    >
                      {fmt(v)}
                    </text>
                  ) : null}
                </g>
              )
            })}
            {categoryLabel(i, nameOf(t, c.label, c.key))}
          </parts.Mark>
        )
      })}
    </>,
  )
}

const statText = (id: string, v: number, locale: string): string =>
  id === "topShare" ? `${formatNumber(v, locale)}%` : formatNumber(v, locale)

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
  const model = useMemo(() => buildChartModel(items, fields, config), [items, fields, config])
  const flags = config.flags
  const entries =
    config.type === "pie"
      ? model.slices.map((s) => ({ key: s.key, label: s.label, color: s.color, value: s.value }))
      : model.series.map((s) => ({
          key: s.key,
          label: s.label,
          color: s.color,
          value: s.values.reduce((a, b) => a + b, 0),
        }))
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
      <Graphic model={model} t={t} locale={locale} onSelect={props.onSelect ?? (() => {})} />
      {flags.includes("legend") ? (
        <ul className="dv-legend">
          {entries.map((e) => (
            <li key={e.key}>
              <i style={{ background: e.color }} />
              {nameOf(t, e.label, e.key)}
              {flags.includes("legendValues") ? <b>{formatNumber(e.value, locale)}</b> : null}
            </li>
          ))}
        </ul>
      ) : null}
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
  return (
    <ChartBlock
      items={result.items}
      fields={fields}
      config={config}
      t={t}
      locale={locale}
      // "Other" stands for several values, which a slice can't hold: it clears the slice.
      onSelect={(key) => void (key === OTHER_KEY ? api.setSlice("") : api.setSlice(config.x, key))}
    />
  )
}
