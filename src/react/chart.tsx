"use client"

/** Chart layout (Q5, Q22, ADR 0003): an SVG renderer of the chart model, with marks the keyboard and agents can reach. */
import { createParts } from "@ui-sdk/react/primitive"
import { SettingsIcon } from "lucide-react"
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { chart } from "../core/chart/chart.ts"
import {
  buildChartModel,
  type ChartModel,
  chartOptions,
  isStacked,
  niceScale,
  OTHER_KEY,
} from "../model/chart.ts"
import { type Fields, fieldLabel, type Item } from "../model/fields.ts"
import { formatNumber, type Translator } from "../model/i18n.ts"
import { type ChartConfig, resolveChart } from "../model/state.ts"
import { ChartPanel } from "./chart-panel.tsx"
import { useViewer } from "./viewer.tsx"

const parts = createParts(chart, { root: "svg", mark: "g" })

/** The drawing's size before it is measured, and its height. */
const WIDTH = 640
const HEIGHT = 320
/** The widest a bar gets, the gap between two fills, and the rounding of a bar's end. */
const BAR = 48
const GAP = 2
const ROUND = 4
/** About how wide a letter of an axis label is. */
const LETTER = 6.5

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

/** A bar, rounded at the end away from its axis. */
function bar(
  x: number,
  y: number,
  w: number,
  h: number,
  horizontal: boolean,
  end: boolean,
): string {
  const r = end ? Math.min(ROUND, w / 2, h / 2) : 0
  return horizontal
    ? `M ${x} ${y} h ${w - r} q ${r} 0 ${r} ${r} v ${h - 2 * r} q 0 ${r} ${-r} ${r} h ${r - w} Z`
    : `M ${x} ${y + h} v ${r - h} q 0 ${-r} ${r} ${-r} h ${w - 2 * r} q ${r} 0 ${r} ${r} v ${h - r} Z`
}

const cut = (text: string, room: number): string => {
  const letters = Math.max(1, Math.floor(room / LETTER))
  return text.length > letters ? `${text.slice(0, Math.max(1, letters - 1))}…` : text
}

const nameOf = (t: Translator, label: string, key: string): string =>
  key === OTHER_KEY ? t("chart.other") : label || t("common.noValue")

interface Row {
  key: string
  name: string
  color: string
  value: string
}

interface Mark {
  key: string
  name: string
  rows: Row[]
}

/** Every mark of a model, with the values its card and its description give. */
function marksOf(model: ChartModel, t: Translator, locale: string): Mark[] {
  const fmt = (v: number): string => formatNumber(v, locale)
  if (model.config.type === "pie")
    return model.slices.map((s) => {
      const name = nameOf(t, s.label, s.key)
      const value = `${fmt(s.value)} (${fmt(s.percent)}%)`
      return { key: s.key, name, rows: [{ key: s.key, name: "", color: s.color, value }] }
    })
  const many = model.series.length > 1
  return model.categories.map((c, i) => ({
    key: c.key,
    name: nameOf(t, c.label, c.key),
    rows: model.series.map((s) => ({
      key: s.key,
      name: many ? nameOf(t, s.label, s.key) : "",
      color: s.color,
      value: fmt(s.values[i] as number),
    })),
  }))
}

const describe = (mark: Mark): string =>
  `${mark.name}: ${mark.rows.map((r) => (r.name ? `${r.name} ${r.value}` : r.value)).join(", ")}`

/** A mark of the primitive, with the card that hovering or focusing it shows. */
function Marked({ mark, children }: { mark: Mark; children: ReactNode }): ReactNode {
  // Read in the browser only: a server has no body to put the card in.
  const [body, setBody] = useState<HTMLElement>()
  useEffect(() => setBody(document.body), [])
  return (
    <Tooltip delay={0}>
      <parts.Mark
        value={mark.key}
        render={<TooltipTrigger render={<g data-slot="chart-mark" />} />}
      >
        {children}
      </parts.Mark>
      {/* Out of the drawing, as an SVG shows no HTML: only once there is somewhere to put it. */}
      {body ? (
        <TooltipContent className="pointer-events-none" container={body}>
          <div data-testid="chart-tip" className="dv-chart-tip">
            <strong>{mark.name}</strong>
            {mark.rows.map((r) => (
              <span key={r.key}>
                <i style={{ background: r.color }} />
                {r.name}
                <b>{r.value}</b>
              </span>
            ))}
          </div>
        </TooltipContent>
      ) : null}
    </Tooltip>
  )
}

interface GraphicProps {
  model: ChartModel
  t: Translator
  locale: string
  onSelect: (key: string) => void
}

function Graphic({ model, t, locale, onSelect }: GraphicProps): ReactNode {
  const { config } = model
  const flags = config.flags
  const [width, measure] = useWidth()
  const fmt = (v: number): string => formatNumber(v, locale)
  const marks = marksOf(model, t, locale)
  const n = Math.max(1, model.categories.length)
  const horizontal = config.type === "bar" || config.type === "stacked-bar"
  const stacked = isStacked(config.type)
  // Lying bars need room for each category, more when several bars share it.
  const height = horizontal
    ? Math.max(HEIGHT, n * Math.max(28, stacked ? 0 : model.series.length * 16))
    : HEIGHT
  const root = (children: ReactNode): ReactNode => (
    <parts.Root
      ref={measure}
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      descriptions={Object.fromEntries(marks.map((m) => [m.key, describe(m)]))}
      label={t(`chart.type.${config.type}`)}
      onMarkSelect={(key) => onSelect(key)}
      className="dv-chart-svg"
    >
      {children}
    </parts.Root>
  )
  if (config.type === "pie") {
    const total = model.slices.reduce((s, x) => s + x.value, 0)
    const radius = Math.max(40, Math.min(120, width / 2 - 40))
    const cx = width / 2
    const cy = height / 2
    let angle = 0
    return root(
      model.slices.map((s, i) => {
        const from = angle
        angle += total > 0 ? (s.value / total) * Math.PI * 2 : 0
        const mid = (from + angle) / 2
        return (
          <Marked key={s.key} mark={marks[i] as Mark}>
            <path
              className="dv-chart-slice"
              d={arc(cx, cy, radius, flags.includes("donut") ? radius / 2 : 0, from, angle)}
              fill={s.color}
            />
            {flags.includes("percentLabels") && s.value > 0 ? (
              <text
                x={cx + (radius + 18) * Math.sin(mid)}
                y={cy - (radius + 18) * Math.cos(mid) + 4}
                textAnchor="middle"
                fontSize={12}
              >
                {fmt(s.percent)}%
              </text>
            ) : null}
          </Marked>
        )
      }),
    )
  }
  const scale = niceScale(model.max)
  const names = marks.map((m) => m.name)
  const longest = Math.max(0, ...names.map((name) => name.length)) * LETTER
  const left = horizontal ? Math.min(longest + 12, width / 3) : 44
  const pad = { l: left, r: 28, t: 20, b: 28 }
  const pw = Math.max(1, width - pad.l - pad.r)
  const ph = height - pad.t - pad.b
  const band = (horizontal ? ph : pw) / n
  // Standing labels that would touch are thinned out.
  const every = horizontal ? 1 : Math.max(1, Math.ceil(48 / band))
  const axis = (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: SVG decoration, nothing inside is focusable
    <g aria-hidden="true" className="dv-chart-axis">
      {scale.ticks.map((tick) => {
        const at = tick / scale.max
        const x = pad.l + at * pw
        const y = pad.t + ph * (1 - at)
        return (
          <g key={tick}>
            <line
              x1={horizontal ? x : pad.l}
              x2={horizontal ? x : pad.l + pw}
              y1={horizontal ? pad.t : y}
              y2={horizontal ? pad.t + ph : y}
              data-base={tick === 0 || undefined}
            />
            <text
              x={horizontal ? x : pad.l - 8}
              y={horizontal ? height - 10 : y + 4}
              textAnchor={horizontal ? "middle" : "end"}
            >
              {fmt(tick)}
            </text>
          </g>
        )
      })}
    </g>
  )
  const categoryLabel = (i: number): ReactNode => {
    const name = names[i] as string
    if (horizontal)
      return (
        <text x={pad.l - 8} y={pad.t + band * (i + 0.5) + 4} textAnchor="end" fontSize={11}>
          {cut(name, left - 12)}
        </text>
      )
    return i % every === 0 ? (
      <text x={pad.l + band * (i + 0.5)} y={height - 10} textAnchor="middle" fontSize={11}>
        {cut(name, band * every)}
      </text>
    ) : null
  }
  /** What a category answers to the pointer on, wider than what is drawn. */
  const hit = (i: number): ReactNode => (
    <rect
      className="dv-chart-hit"
      x={horizontal ? pad.l : pad.l + band * i}
      y={horizontal ? pad.t + band * i : pad.t}
      width={horizontal ? pw : band}
      height={horizontal ? band : ph}
    />
  )
  if (config.type === "line" || config.type === "area") {
    const point = (i: number, v: number): [number, number] => [
      pad.l + band * (i + 0.5),
      pad.t + ph * (1 - v / scale.max),
    ]
    return root(
      <>
        {axis}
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
                  points={`${first[0]},${pad.t + ph} ${line} ${last[0]},${pad.t + ph}`}
                  fill={s.color}
                  opacity={0.18}
                />
              ) : null}
              <polyline points={line} fill="none" stroke={s.color} strokeWidth={2} />
              {pts.map(([x, y], i) => (
                <g key={model.categories[i]?.key}>
                  {flags.includes("points") ? (
                    <circle className="dv-chart-point" cx={x} cy={y} r={4} fill={s.color} />
                  ) : null}
                  {flags.includes("values") && i % every === 0 ? (
                    <text x={x} y={y - 8} textAnchor="middle" fontSize={11}>
                      {fmt(s.values[i] as number)}
                    </text>
                  ) : null}
                </g>
              ))}
            </g>
          )
        })}
        {model.categories.map((c, i) => (
          <Marked key={c.key} mark={marks[i] as Mark}>
            {hit(i)}
            <line
              className="dv-chart-cross"
              x1={pad.l + band * (i + 0.5)}
              x2={pad.l + band * (i + 0.5)}
              y1={pad.t}
              y2={pad.t + ph}
            />
            {categoryLabel(i)}
          </Marked>
        ))}
      </>,
    )
  }
  const side = stacked ? 1 : model.series.length
  const thick = Math.max(1, Math.min(BAR, (band * 0.8) / side))
  return root(
    <>
      {axis}
      {model.categories.map((c, i) => {
        let offset = 0
        const top = model.series.reduce((at, s, si) => ((s.values[i] as number) > 0 ? si : at), 0)
        return (
          <Marked key={c.key} mark={marks[i] as Mark}>
            {hit(i)}
            {model.series.map((s, si) => {
              const v = s.values[i] as number
              const len = (v / scale.max) * (horizontal ? pw : ph)
              const along = band * i + (band - thick * side) / 2 + (stacked ? 0 : thick * si)
              const x = horizontal ? pad.l + offset : pad.l + along
              const y = horizontal ? pad.t + along : pad.t + ph - len - offset
              if (stacked) offset += len
              // Two fills never touch: the background parts them.
              const across = Math.max(1, thick - (side > 1 ? GAP : 0))
              const length = Math.max(0, len - (stacked && si < top ? GAP : 0))
              const lift = horizontal ? 0 : len - length
              return (
                <g key={s.key}>
                  {length > 0 ? (
                    <path
                      className="dv-chart-bar"
                      d={bar(
                        x,
                        y + lift,
                        horizontal ? length : across,
                        horizontal ? across : length,
                        horizontal,
                        !stacked || si === top,
                      )}
                      fill={s.color}
                    />
                  ) : null}
                  {flags.includes("values") && v > 0 && !stacked && thick >= 20 ? (
                    <text
                      x={horizontal ? x + len + 6 : x + across / 2}
                      y={horizontal ? y + across / 2 + 4 : y - 6}
                      textAnchor={horizontal ? "start" : "middle"}
                      fontSize={11}
                    >
                      {fmt(v)}
                    </text>
                  ) : null}
                </g>
              )
            })}
            {flags.includes("values") && stacked && offset > 0 && (horizontal || band >= 28) ? (
              <text
                x={horizontal ? pad.l + offset + 6 : pad.l + band * (i + 0.5)}
                y={horizontal ? pad.t + band * (i + 0.5) + 4 : pad.t + ph - offset - 6}
                textAnchor={horizontal ? "start" : "middle"}
                fontSize={11}
              >
                {fmt(
                  Number(model.series.reduce((a, s) => a + (s.values[i] as number), 0).toFixed(2)),
                )}
              </text>
            ) : null}
            {categoryLabel(i)}
          </Marked>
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
  const model = useMemo(() => {
    const built = buildChartModel(items, fields, config)
    // Without a grouping, the one series is named after what it measures.
    return config.group
      ? built
      : { ...built, series: built.series.map((s) => ({ ...s, label: t(`agg.${config.y.op}`) })) }
  }, [items, fields, config, t])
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
      {/* One series is what the title says it is: it needs no legend. */}
      {flags.includes("legend") && (config.type === "pie" || model.series.length > 1) ? (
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
  const [configuring, setConfiguring] = useState(false)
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
          onSelect={(key) =>
            void (key === OTHER_KEY ? api.setSlice("") : api.setSlice(config.x, key))
          }
        />
      </div>
      <CollapsibleContent className="dv-chart-side">
        <ChartPanel config={config} onClose={() => setConfiguring(false)} />
      </CollapsibleContent>
    </Collapsible>
  )
}
