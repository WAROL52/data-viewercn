"use client"
/** Table layout (Q14): sortable headers, groups with aggregates, inline editing, item actions. */
import type { ReactElement } from "react"
import { fieldLabel, type Item } from "../core/fields.ts"
import type { MessageKey } from "../core/i18n.ts"
import type { SortRule } from "../core/state.ts"
import {
  ActionsMenu,
  EditableCell,
  formatAggregate,
  h,
  ItemLink,
  StateLink,
  useViewer,
} from "./core.ts"

/** Sort cycle of a header: ascending, descending, then off. */
export function nextSort(sort: SortRule[], field: string): SortRule[] {
  const current = sort[0]
  if (current?.field !== field) return [{ field, dir: "asc" }]
  return current.dir === "asc" ? [{ field, dir: "desc" }] : []
}

export function TableView(): ReactElement {
  const ctx = useViewer()
  const { state, fields, result, t } = ctx
  const columns = state.fields ?? Object.keys(fields)
  const first = columns[0]
  const hasActions = ctx.actions.length > 0
  const row = (item: Item): ReactElement =>
    h(
      "tr",
      { key: String(item.id), "data-id": String(item.id) },
      ...columns.map((k) =>
        h(
          "td",
          { key: k },
          k === first
            ? h(ItemLink, { item }, h(EditableCell, { field: k, item }))
            : h(EditableCell, { field: k, item }),
        ),
      ),
      hasActions ? h("td", { key: "actions" }, h(ActionsMenu, { item })) : null,
    )
  const aggLabel =
    state.aggregate.op === "count" ? "" : `${t(`agg.${state.aggregate.op}` as MessageKey)}: `
  const body = result.groups
    ? result.groups.flatMap((g) => [
        h(
          "tr",
          { key: `g-${g.key}`, className: "dv-group" },
          h(
            "th",
            { colSpan: columns.length + (hasActions ? 1 : 0), scope: "colgroup" },
            g.label || t("common.noValue"),
            " · ",
            t("common.items", { n: g.items.length }),
            state.aggregate.op === "count"
              ? null
              : ` · ${aggLabel}${formatAggregate(ctx, g.aggregate)}`,
          ),
        ),
        ...g.items.map(row),
      ])
    : result.items.map(row)
  return h(
    "table",
    { className: "dv-table" },
    h(
      "thead",
      null,
      h(
        "tr",
        null,
        ...columns.map((k) => {
          const active = state.sort[0]?.field === k
          return h(
            "th",
            {
              key: k,
              scope: "col",
              "aria-sort": active
                ? state.sort[0]?.dir === "asc"
                  ? "ascending"
                  : "descending"
                : "none",
            },
            h(
              StateLink,
              { next: { ...state, sort: nextSort(state.sort, k) } },
              fieldLabel(k, fields[k]),
              active ? (state.sort[0]?.dir === "asc" ? " ▲" : " ▼") : "",
            ),
          )
        }),
        hasActions ? h("th", { key: "actions" }) : null,
      ),
    ),
    h(
      "tbody",
      null,
      ...(result.items.length
        ? body
        : [
            h(
              "tr",
              { key: "empty" },
              h("td", { colSpan: columns.length + 1, className: "dv-empty" }, t("common.empty")),
            ),
          ]),
    ),
  )
}
