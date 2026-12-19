"use client"
/** Dashboard layout (Q9, Q23): rows with their own column count, merged cells, editing in place. */
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactElement,
  useState,
} from "react"
import {
  addRow,
  addSection,
  type DashboardDef,
  type DashRow,
  type DashSection,
  defaultDashboard,
  duplicateSection,
  moveRow,
  moveSection,
  normalize,
  ROW_COLS,
  ROW_HEIGHTS,
  type RowCols,
  type RowHeight,
  removeRow,
  removeSection,
  SECTION_KINDS,
  type SectionKind,
  shiftSection,
  updateRow,
  updateSection,
} from "../core/dashboard.ts"
import { aggregate, filterItems } from "../core/engine.ts"
import { fieldLabel } from "../core/fields.ts"
import type { MessageKey } from "../core/i18n.ts"
import { AGG_OPS, type Aggregate, resolveChart } from "../core/state.ts"
import { ChartBlock, ChartConfigFields, chartFromForm } from "./chart.ts"
import { CellValue, formatAggregate, h, ItemLink, useViewer, type ViewerContext } from "./core.ts"

const aggText = (a: Aggregate): string => (a.field ? `${a.op}:${a.field}` : "count")
const parseAgg = (v: string): Aggregate => {
  const [op, field] = v.split(":")
  return field ? { op: op as Aggregate["op"], field } : { op: "count" }
}
const opt = (value: string | number, label: string): ReactElement =>
  h("option", { key: value, value }, label)

function SectionBody(props: { section: DashSection; ctx: ViewerContext }): ReactElement {
  const { section: s, ctx } = props
  const items = filterItems(ctx.result.items, ctx.fields, s.q, { today: ctx.today })
  if (s.kind === "chart")
    return h(ChartBlock, {
      items,
      fields: ctx.fields,
      config: resolveChart(s.chart, ctx.fields),
      t: ctx.t,
      locale: ctx.locale,
    })
  if (s.kind === "stat") {
    const agg = s.stat?.aggregate ?? { op: "count" as const }
    return h(
      "p",
      { className: "dv-stat-card" },
      h("strong", null, formatAggregate(ctx, aggregate(items, agg, ctx.fields))),
      s.stat?.label ? h("span", null, s.stat.label) : null,
    )
  }
  if (s.kind === "table") {
    const keys = s.table?.fields.length ? s.table.fields : Object.keys(ctx.fields).slice(0, 3)
    const first = keys[0] as string
    return h(
      "table",
      { className: "dv-mini" },
      h(
        "thead",
        null,
        h("tr", null, ...keys.map((k) => h("th", { key: k }, fieldLabel(k, ctx.fields[k])))),
      ),
      h(
        "tbody",
        null,
        ...items
          .slice(0, s.table?.limit ?? 6)
          .map((i) =>
            h(
              "tr",
              { key: String(i.id) },
              ...keys.map((k) =>
                h(
                  "td",
                  { key: k },
                  k === first
                    ? h(ItemLink, { item: i }, h(CellValue, { field: k, item: i }))
                    : h(CellValue, { field: k, item: i }),
                ),
              ),
            ),
          ),
      ),
    )
  }
  return h("p", { className: "dv-text" }, s.text ?? "")
}

function SectionConfig(props: {
  section: DashSection
  def: DashboardDef
  ctx: ViewerContext
  apply(def: DashboardDef): void
}): ReactElement {
  const { section: s, def, ctx, apply } = props
  const t = ctx.t
  const set = (patch: Partial<DashSection>): void => apply(updateSection(def, s.id, patch))
  const text = (label: string, value: string, onChange: (v: string) => void): ReactElement =>
    h(
      "label",
      { className: "dv-field" },
      h("span", null, label),
      h("input", {
        type: "text",
        defaultValue: value,
        onChange: (e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
      }),
    )
  const nums = Object.keys(ctx.fields).filter((k) => ctx.fields[k]?.type === "number")
  const aggs = [
    opt("count", t("agg.count")),
    ...AGG_OPS.filter((o) => o !== "count").flatMap((op) =>
      nums.map((k) =>
        opt(`${op}:${k}`, `${t(`agg.${op}` as MessageKey)} · ${fieldLabel(k, ctx.fields[k])}`),
      ),
    ),
  ]
  return h(
    "div",
    { className: "dv-section-config" },
    text(t("dashboard.title"), s.title, (title) => set({ title })),
    h(
      "label",
      { className: "dv-field" },
      h("span", null, t("dashboard.title")),
      h(
        "select",
        {
          name: "kind",
          defaultValue: s.kind,
          onChange: (e: ChangeEvent<HTMLSelectElement>) =>
            set(kindDefaults(def, e.target.value as SectionKind, s)),
        },
        ...SECTION_KINDS.map((k) => opt(k, t(`dashboard.kind.${k}` as MessageKey))),
      ),
    ),
    s.kind === "text" ? null : text(t("dashboard.filter"), s.q, (q) => set({ q })),
    s.kind === "chart"
      ? h(
          "form",
          {
            onChange: (e: FormEvent<HTMLFormElement>) =>
              set({ chart: chartFromForm(e.currentTarget, ctx.fields) }),
          },
          h(ChartConfigFields, {
            config: resolveChart(s.chart, ctx.fields),
            fields: ctx.fields,
            t,
          }),
        )
      : null,
    s.kind === "stat"
      ? h(
          "label",
          { className: "dv-field" },
          h("span", null, t("chart.y")),
          h(
            "select",
            {
              name: "stat",
              defaultValue: aggText(s.stat?.aggregate ?? { op: "count" }),
              onChange: (e: ChangeEvent<HTMLSelectElement>) =>
                set({ stat: { ...s.stat, aggregate: parseAgg(e.target.value) } }),
            },
            ...aggs,
          ),
        )
      : null,
    s.kind === "table"
      ? h(
          "label",
          { className: "dv-field" },
          h("span", null, t("dashboard.limit")),
          h(
            "select",
            {
              name: "limit",
              defaultValue: String(s.table?.limit ?? 6),
              onChange: (e: ChangeEvent<HTMLSelectElement>) =>
                set({ table: { fields: s.table?.fields ?? [], limit: Number(e.target.value) } }),
            },
            ...[3, 6, 10, 20].map((n) => opt(n, String(n))),
          ),
        )
      : null,
    s.kind === "text"
      ? h(
          "label",
          { className: "dv-field" },
          h("span", null, t("dashboard.content")),
          h("textarea", {
            defaultValue: s.text ?? "",
            onChange: (e: ChangeEvent<HTMLTextAreaElement>) => set({ text: e.target.value }),
          }),
        )
      : null,
  )
}

/** The fields a section needs when its kind changes. */
function kindDefaults(def: DashboardDef, kind: SectionKind, s: DashSection): Partial<DashSection> {
  const fresh = addSection(def, kind).sections.at(-1) as DashSection
  return {
    kind,
    chart: s.chart ?? fresh.chart,
    stat: s.stat ?? fresh.stat,
    table: s.table ?? fresh.table,
    text: s.text ?? fresh.text,
  }
}

export function DashboardView(): ReactElement {
  const ctx = useViewer()
  const t = ctx.t
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<string | undefined>()
  const def = normalize(ctx.dashboard ?? defaultDashboard())
  const canEdit = Boolean(ctx.setDashboard)
  const live = canEdit && editing
  const apply = (next: DashboardDef): void => ctx.setDashboard?.(normalize(next))
  const drop =
    (rowId: string, beforeId?: string) =>
    (e: DragEvent): void => {
      e.preventDefault()
      apply(moveSection(def, e.dataTransfer.getData("text/plain"), rowId, beforeId))
    }
  const over = (e: DragEvent): void => e.preventDefault()
  const rowIndex = (id: string): number => def.rows.findIndex((r) => r.id === id)
  const button = (label: string, onClick: () => void, text: string): ReactElement =>
    h("button", { type: "button", "aria-label": label, title: label, onClick }, text)

  const rowControls = (r: DashRow, i: number): ReactElement =>
    h(
      "div",
      { key: `c${r.id}`, className: "dv-row-controls" },
      h("strong", null, t("dashboard.row", { n: i + 1 })),
      h(
        "select",
        {
          "aria-label": t("dashboard.columns"),
          value: r.cols,
          onChange: (e: ChangeEvent<HTMLSelectElement>) =>
            apply(updateRow(def, r.id, { cols: Number(e.target.value) as RowCols })),
        },
        ...ROW_COLS.map((c) => opt(c, String(c))),
      ),
      h(
        "select",
        {
          "aria-label": t("dashboard.height"),
          value: r.height,
          onChange: (e: ChangeEvent<HTMLSelectElement>) =>
            apply(updateRow(def, r.id, { height: e.target.value as RowHeight })),
        },
        ...ROW_HEIGHTS.map((x) => opt(x, t(`height.${x}` as MessageKey))),
      ),
      h(
        "select",
        {
          "aria-label": t("dashboard.addSection"),
          value: "",
          onChange: (e: ChangeEvent<HTMLSelectElement>) =>
            apply(addSection(def, e.target.value as SectionKind, r.id)),
        },
        opt("", `+ ${t("dashboard.addSection")}`),
        ...SECTION_KINDS.map((k) => opt(k, t(`dashboard.kind.${k}` as MessageKey))),
      ),
      button(t("dashboard.moveUp"), () => apply(moveRow(def, r.id, -1)), "↑"),
      button(t("dashboard.moveDown"), () => apply(moveRow(def, r.id, 1)), "↓"),
      button(t("dashboard.removeRow"), () => apply(removeRow(def, r.id)), "🗑"),
    )

  const cell = (s: DashSection): ReactElement => {
    const i = rowIndex(s.row)
    const r = def.rows[i] as DashRow
    return h(
      "section",
      {
        key: s.id,
        className: `dv-section${selected === s.id ? " dv-selected" : ""}`,
        "data-id": s.id,
        "data-kind": s.kind,
        draggable: live,
        style: {
          gridColumn: `span ${(12 / r.cols) * s.span}`,
          gridRow: `${i + 1} / span ${s.rowSpan}`,
        },
        onDragStart: (e: DragEvent) => e.dataTransfer.setData("text/plain", s.id),
        onDragOver: live ? over : undefined,
        onDrop: live ? drop(s.row, s.id) : undefined,
      },
      h(
        "header",
        null,
        h("h3", null, s.title),
        live
          ? h(
              "span",
              { className: "dv-section-tools" },
              button(t("dashboard.moveLeft"), () => apply(shiftSection(def, s.id, -1)), "‹"),
              button(t("dashboard.moveRight"), () => apply(shiftSection(def, s.id, 1)), "›"),
              button(
                `${t("dashboard.span")} −`,
                () => apply(updateSection(def, s.id, { span: s.span - 1 })),
                "⇤",
              ),
              button(
                `${t("dashboard.span")} +`,
                () => apply(updateSection(def, s.id, { span: s.span + 1 })),
                "⇥",
              ),
              button(
                `${t("dashboard.rowSpan")} −`,
                () => apply(updateSection(def, s.id, { rowSpan: s.rowSpan - 1 })),
                "⤒",
              ),
              button(
                `${t("dashboard.rowSpan")} +`,
                () => apply(updateSection(def, s.id, { rowSpan: s.rowSpan + 1 })),
                "⤓",
              ),
              button(
                t("common.edit", { field: s.title }),
                () => setSelected(selected === s.id ? undefined : s.id),
                "⚙",
              ),
              button(t("common.duplicate"), () => apply(duplicateSection(def, s.id)), "⧉"),
              button(t("common.delete"), () => apply(removeSection(def, s.id)), "✕"),
            )
          : null,
      ),
      h(SectionBody, { section: s, ctx }),
      live && selected === s.id ? h(SectionConfig, { section: s, def, ctx, apply }) : null,
    )
  }

  return h(
    "div",
    { className: "dv-dashboard" },
    canEdit
      ? h(
          "div",
          { className: "dv-dashboard-bar" },
          button(
            editing ? t("dashboard.done") : t("dashboard.edit"),
            () => setEditing(!editing),
            editing ? t("dashboard.done") : t("dashboard.edit"),
          ),
          live
            ? button(t("dashboard.addRow"), () => apply(addRow(def)), t("dashboard.addRow"))
            : null,
        )
      : null,
    live ? h("div", { className: "dv-rows-panel" }, ...def.rows.map(rowControls)) : null,
    h(
      "div",
      {
        className: "dv-grid",
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
          gridTemplateRows: def.rows
            .map((r) => `minmax(${{ s: 120, m: 240, l: 400 }[r.height]}px, auto)`)
            .join(" "),
        },
      },
      ...def.rows.flatMap((r, i) =>
        live && !def.sections.some((s) => s.row === r.id)
          ? [
              h(
                "p",
                {
                  key: `e${r.id}`,
                  className: "dv-empty-row",
                  style: { gridColumn: "1 / -1", gridRow: i + 1 },
                  onDragOver: over,
                  onDrop: drop(r.id),
                },
                t("dashboard.emptyRow"),
              ),
            ]
          : [],
      ),
      ...def.sections.map(cell),
    ),
  )
}
