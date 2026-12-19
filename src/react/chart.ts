"use client"
/** Chart layout (Q5, Q22): an SVG renderer for the core chart model, with the "Configure chart" panel. */
import type { ReactElement } from "react"
import { buildChartModel, type ChartModel, isStacked } from "../core/chart.ts"
import { type Fields, fieldLabel, type Item } from "../core/fields.ts"
import { formatNumber, type MessageKey, type Translator } from "../core/i18n.ts"
import {
  AGG_OPS,
  CHART_FLAGS,
  CHART_STATS,
  CHART_TYPES,
  type ChartConfig,
  type ChartFlag,
  type ChartType,
  parseState,
  resolveChart,
} from "../core/state.ts"
import { h, StateForm, useViewer } from "./core.ts"

/** Which display options each chart type offers (the type registry). */
export const FLAGS_BY_TYPE: Record<ChartType, ChartFlag[]> = {
  bar: ["values", "legend", "legendValues", "dataTable"],
  column: ["values", "legend", "legendValues", "dataTable"],
  "stacked-bar": ["values", "percent", "legend", "legendValues", "dataTable"],
  "stacked-column": ["values", "percent", "legend", "legendValues", "dataTable"],
  line: ["values", "points", "legend", "legendValues", "dataTable"],
  area: ["values", "legend", "legendValues", "dataTable"],
  pie: ["legend", "legendValues", "donut", "percentLabels", "dataTable"],
}

const W = 600
const H = 320
const PAD = { l: 48, r: 12, t: 16, b: 40 }
const PW = W - PAD.l - PAD.r
const PH = H - PAD.t - PAD.b

const svg = (children: ReactElement[], label: string): ReactElement =>
  h(
    "svg",
    { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label, className: "dv-chart-svg" },
    ...children,
  )

function arc(cx: number, cy: number, r: number, inner: number, from: number, to: number): string {
  const p = (radius: number, a: number): string =>
    `${(cx + radius * Math.sin(a)).toFixed(2)} ${(cy - radius * Math.cos(a)).toFixed(2)}`
  const large = to - from > Math.PI ? 1 : 0
  if (to - from >= Math.PI * 2 - 1e-6) {
    return `M ${p(r, 0)} A ${r} ${r} 0 1 1 ${p(r, Math.PI)} A ${r} ${r} 0 1 1 ${p(r, 0)} Z`
  }
  const outer = `M ${p(r, from)} A ${r} ${r} 0 ${large} 1 ${p(r, to)}`
  return inner > 0
    ? `${outer} L ${p(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${p(inner, from)} Z`
    : `${outer} L ${cx} ${cy} Z`
}

export function ChartGraphic(props: {
  model: ChartModel
  t: Translator
  locale: string
}): ReactElement {
  const { model, locale } = props
  const { config } = model
  const flags = config.flags
  const label = props.t(`chart.type.${config.type}` as MessageKey)
  const fmt = (v: number): string => formatNumber(v, locale)
  if (config.type === "pie") {
    const total = model.slices.reduce((s, x) => s + x.value, 0)
    let angle = 0
    const parts = model.slices.map((s) => {
      const from = angle
      angle += total > 0 ? (s.value / total) * Math.PI * 2 : 0
      const mid = (from + angle) / 2
      return h(
        "g",
        { key: s.key },
        h("path", {
          d: arc(W / 2, H / 2, 120, flags.includes("donut") ? 60 : 0, from, angle),
          fill: s.color,
          "data-key": s.key,
        }),
        flags.includes("percentLabels") && s.value > 0
          ? h(
              "text",
              {
                x: W / 2 + 90 * Math.sin(mid),
                y: H / 2 - 90 * Math.cos(mid),
                textAnchor: "middle",
                fontSize: 12,
              },
              `${fmt(s.percent)}%`,
            )
          : null,
      )
    })
    return svg(parts, label)
  }
  const n = Math.max(1, model.categories.length)
  const max = model.max || 1
  const horizontal = config.type === "bar" || config.type === "stacked-bar"
  const stacked = isStacked(config.type)
  const band = (horizontal ? PH : PW) / n
  const parts: ReactElement[] = [
    h("line", {
      key: "axis",
      x1: PAD.l,
      y1: PAD.t,
      x2: PAD.l,
      y2: PAD.t + PH,
      stroke: "currentColor",
      opacity: 0.4,
    }),
    h("line", {
      key: "base",
      x1: PAD.l,
      y1: PAD.t + PH,
      x2: PAD.l + PW,
      y2: PAD.t + PH,
      stroke: "currentColor",
      opacity: 0.4,
    }),
  ]
  parts.push(
    h(
      "text",
      { key: "max", x: PAD.l - 6, y: PAD.t + 10, textAnchor: "end", fontSize: 11 },
      fmt(model.max),
    ),
    h("text", { key: "zero", x: PAD.l - 6, y: PAD.t + PH, textAnchor: "end", fontSize: 11 }, "0"),
  )
  model.categories.forEach((c, i) => {
    const text = c.label || props.t("common.noValue")
    parts.push(
      horizontal
        ? h(
            "text",
            {
              key: `c${i}`,
              x: PAD.l - 6,
              y: PAD.t + band * (i + 0.5) + 4,
              textAnchor: "end",
              fontSize: 11,
            },
            text,
          )
        : h(
            "text",
            {
              key: `c${i}`,
              x: PAD.l + band * (i + 0.5),
              y: H - 16,
              textAnchor: "middle",
              fontSize: 11,
            },
            text,
          ),
    )
  })
  if (config.type === "line" || config.type === "area") {
    const pt = (i: number, v: number): [number, number] => [
      PAD.l + band * (i + 0.5),
      PAD.t + PH * (1 - v / max),
    ]
    model.series.forEach((s) => {
      const pts = s.values.map((v, i) => pt(i, v))
      const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
      if (config.type === "area" && pts.length) {
        const first = pts[0] as [number, number]
        const last = pts[pts.length - 1] as [number, number]
        parts.push(
          h("polygon", {
            key: `a${s.key}`,
            points: `${first[0]},${PAD.t + PH} ${line} ${last[0]},${PAD.t + PH}`,
            fill: s.color,
            opacity: 0.35,
          }),
        )
      }
      parts.push(
        h("polyline", {
          key: `l${s.key}`,
          points: line,
          fill: "none",
          stroke: s.color,
          strokeWidth: 2,
        }),
      )
      pts.forEach(([x, y], i) => {
        if (flags.includes("points"))
          parts.push(h("circle", { key: `p${s.key}${i}`, cx: x, cy: y, r: 3.5, fill: s.color }))
        if (flags.includes("values"))
          parts.push(
            h(
              "text",
              { key: `v${s.key}${i}`, x, y: y - 6, textAnchor: "middle", fontSize: 10 },
              fmt(s.values[i] as number),
            ),
          )
      })
    })
    return svg(parts, label)
  }
  const groupW = (band * 0.8) / (stacked ? 1 : model.series.length)
  model.categories.forEach((_c, i) => {
    let offset = 0
    model.series.forEach((s, si) => {
      const v = s.values[i] as number
      const len = (v / max) * (horizontal ? PW : PH)
      const along = band * i + band * 0.1 + (stacked ? 0 : groupW * si)
      const x = horizontal ? PAD.l + offset : PAD.l + along
      const y = horizontal ? PAD.t + along : PAD.t + PH - len - offset
      parts.push(
        h("rect", {
          key: `b${i}-${si}`,
          x,
          y,
          width: horizontal ? len : groupW,
          height: horizontal ? groupW : len,
          fill: s.color,
        }),
      )
      if (flags.includes("values") && v > 0)
        parts.push(
          h(
            "text",
            {
              key: `t${i}-${si}`,
              x: horizontal ? x + len + 4 : x + groupW / 2,
              y: horizontal ? y + groupW / 2 + 4 : y - 4,
              textAnchor: horizontal ? "start" : "middle",
              fontSize: 10,
            },
            fmt(v),
          ),
        )
      if (stacked) offset += len
    })
  })
  return svg(parts, label)
}

const statText = (id: string, v: number, locale: string): string =>
  id === "topShare" ? `${formatNumber(v, locale)}%` : formatNumber(v, locale)

/** The graphic with its legend, statistic cards and data table, for one set of items. */
export function ChartBlock(props: {
  items: Item[]
  fields: Fields
  config: ChartConfig
  t: Translator
  locale: string
}): ReactElement {
  const { config, t, locale } = props
  const model = buildChartModel(props.items, props.fields, config)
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
  const name = (label: string, key: string): string =>
    key === "__other__" ? t("chart.other") : label || t("common.noValue")
  if (props.items.length === 0) return h("p", { className: "dv-empty" }, t("chart.empty"))
  return h(
    "figure",
    { className: "dv-chart" },
    model.stats.length
      ? h(
          "dl",
          { className: "dv-stats" },
          ...model.stats.map((s) =>
            h(
              "div",
              { key: s.id, className: "dv-stat" },
              h("dt", null, t(`chart.stat.${s.id}` as MessageKey)),
              h("dd", null, statText(s.id, s.value, locale)),
            ),
          ),
        )
      : null,
    h(ChartGraphic, { model, t, locale }),
    flags.includes("legend")
      ? h(
          "ul",
          { className: "dv-legend" },
          ...entries.map((e) =>
            h(
              "li",
              { key: e.key },
              h("i", { style: { background: e.color } }),
              name(e.label, e.key),
              flags.includes("legendValues") ? h("b", null, formatNumber(e.value, locale)) : null,
            ),
          ),
        )
      : null,
    flags.includes("dataTable")
      ? h(
          "table",
          { className: "dv-data" },
          h(
            "thead",
            null,
            h(
              "tr",
              null,
              h("th"),
              ...model.series.map((s) => h("th", { key: s.key }, name(s.label, s.key))),
            ),
          ),
          h(
            "tbody",
            null,
            ...model.categories.map((c, i) =>
              h(
                "tr",
                { key: c.key },
                h("th", null, name(c.label, c.key)),
                ...model.series.map((s) =>
                  h("td", { key: s.key }, formatNumber(s.values[i] as number, locale)),
                ),
              ),
            ),
          ),
        )
      : null,
  )
}

const optionEl = (value: string, label: string): ReactElement =>
  h("option", { key: value, value }, label)

/** The "Configure chart" inputs. Names are the URL keys, so a plain GET form works too. */
export function ChartConfigFields(props: {
  config: ChartConfig
  fields: Fields
  t: Translator
}): ReactElement {
  const { config, fields, t } = props
  const keys = Object.keys(fields)
  const nums = keys.filter((k) => fields[k]?.type === "number")
  const yOptions = [
    optionEl("count", t("agg.count")),
    ...AGG_OPS.filter((o) => o !== "count").flatMap((op) =>
      nums.map((k) =>
        optionEl(`${op}:${k}`, `${t(`agg.${op}` as MessageKey)} · ${fieldLabel(k, fields[k])}`),
      ),
    ),
  ]
  const field = (
    name: string,
    label: string,
    value: string,
    options: ReactElement[],
  ): ReactElement =>
    h(
      "label",
      { key: name, className: "dv-field" },
      h("span", null, label),
      h("select", { name, defaultValue: value }, ...options),
    )
  const fieldOpts = keys.map((k) => optionEl(k, fieldLabel(k, fields[k])))
  const y = config.y.field ? `${config.y.op}:${config.y.field}` : "count"
  const shown = FLAGS_BY_TYPE[config.type]
  return h(
    "fieldset",
    { className: "dv-chart-config" },
    field(
      "chart",
      t("chart.type"),
      config.type,
      CHART_TYPES.map((c) => optionEl(c, t(`chart.type.${c}` as MessageKey))),
    ),
    field("x", t("chart.x"), config.x, fieldOpts),
    field("cgroup", t("chart.group"), config.group ?? "", [optionEl("", "—"), ...fieldOpts]),
    field("y", t("chart.y"), y, yOptions),
    config.type === "pie"
      ? h(
          "label",
          { className: "dv-field" },
          h("span", null, t("chart.maxSlices")),
          h("input", {
            type: "number",
            name: "cmax",
            min: 1,
            defaultValue: config.maxSlices ?? "",
          }),
        )
      : field(
          "csort",
          t("chart.sort"),
          config.sort,
          (["none", "asc", "desc"] as const).map((s) =>
            optionEl(s, t(`chart.sort.${s}` as MessageKey)),
          ),
        ),
    h("input", { type: "hidden", name: "cflags", value: "" }),
    h(
      "div",
      { className: "dv-checks" },
      h("span", null, t("chart.flags")),
      ...CHART_FLAGS.filter((f) => shown.includes(f)).map((f) =>
        h(
          "label",
          { key: f },
          h("input", {
            type: "checkbox",
            name: "cflags",
            value: f,
            defaultChecked: config.flags.includes(f),
          }),
          t(`chart.flag.${f}` as MessageKey),
        ),
      ),
    ),
    h(
      "div",
      { className: "dv-checks" },
      h("span", null, t("chart.stats")),
      ...CHART_STATS.map((s) =>
        h(
          "label",
          { key: s },
          h("input", {
            type: "checkbox",
            name: "cstats",
            value: s,
            defaultChecked: config.stats.includes(s),
          }),
          t(`chart.stat.${s}` as MessageKey),
        ),
      ),
    ),
  )
}

/** Reads a chart configuration out of a form made of `ChartConfigFields`. */
export function chartFromForm(form: HTMLFormElement, fields: Fields): ChartConfig {
  const params = new URLSearchParams()
  for (const [k, v] of new FormData(form)) if (typeof v === "string") params.append(k, v)
  return resolveChart(parseState(params, fields).chart, fields)
}

export function ChartView(): ReactElement {
  const ctx = useViewer()
  const config = resolveChart(ctx.state.chart, ctx.fields)
  return h(
    "div",
    { className: "dv-chart-view" },
    h(
      StateForm,
      {
        owned: ["chart", "x", "cgroup", "y", "cflags", "cstats", "csort", "cmax"],
        live: true,
        className: "dv-chart-panel",
      },
      h(ChartConfigFields, { config, fields: ctx.fields, t: ctx.t }),
      h("button", { type: "submit" }, ctx.t("common.apply")),
    ),
    h(ChartBlock, {
      items: ctx.result.items,
      fields: ctx.fields,
      config,
      t: ctx.t,
      locale: ctx.locale,
    }),
  )
}
