"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { type ReactNode, useMemo } from "react"
/** Table layout (Q14): the `table` primitive rendered as a grid, with groups, sort headers and cells edited in place. */
import { Button } from "@/components/ui/button"
import { cellId, parseCellId, table } from "../core/table/table.ts"
import { type FieldDef, fieldLabel, type Item, valueKey } from "../model/fields.ts"
import { toggleFilter } from "../model/query.ts"
import {
  buildTable,
  cellText,
  formatAggregate,
  isEditable,
  parseCell,
  type TableItemRow,
} from "../model/table.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(table, {
  root: "div",
  row: "div",
  header: "div",
  cell: "div",
  input: "input",
  error: "div",
})

function CellValue({ field, item }: { field: string; item: Item }): ReactNode {
  const { fields, state, locale, api, t } = useViewer()
  const def = fields[field]
  const text = cellText(def, item[field], locale)
  const color =
    def?.type === "select"
      ? def.options?.find((o) => o.value === valueKey(def, item[field]))?.color
      : undefined
  const shown = (
    <span
      data-type={def?.type}
      data-empty={text === "" ? "" : undefined}
      style={color ? ({ "--dv-color": color } as object) : undefined}
    >
      {text === "" ? t("common.noValue") : text}
    </span>
  )
  // As on GitHub, pressing a value filters by it, and pressing it again stops. The title is not one.
  const title = Object.keys(fields).find((key) => fields[key]?.type === "text")
  const filters = def?.type === "select" || (def?.type === "text" && field !== title)
  if (!filters || text === "") return shown
  return (
    <Button
      variant="ghost"
      size="xs"
      tabIndex={-1}
      title={t("table.filterBy", { value: text })}
      className="-mx-2 h-auto py-0 text-sm font-normal"
      onClick={() => api.setQuery(toggleFilter(state.q, field, text))}
    >
      {shown}
    </Button>
  )
}

export function TableView(): ReactNode {
  const { fields, state, result, t, locale, api, commit, editable } = useViewer()
  const model = useMemo(() => buildTable(result, fields, state), [result, fields, state])
  const items = useMemo(
    () => new Map(model.rows.flatMap((r) => (r.kind === "item" ? [[r.id, r.item] as const] : []))),
    [model],
  )
  const cols = model.columns.length + 1
  const aggLabel = state.aggregate.op === "count" ? "" : `${t(`agg.${state.aggregate.op}`)}: `
  let rowIndex = 0
  return (
    <parts.Root
      rows={model.rows.filter((r) => r.kind === "item").length}
      cols={cols}
      label={t("table.label")}
      read={(id) => {
        const { row, column } = parseCellId(id)
        return valueKey(fields[column], (items.get(row) as Item)[column])
      }}
      readOnly={(id) => {
        const { column } = parseCellId(id)
        return !editable || !isEditable(fields[column])
      }}
      onCellEdit={({ row, column, text }) => {
        const parsed = parseCell(fields[column] as FieldDef, text)
        if (!parsed.ok) return t(parsed.error, parsed.params)
        void commit(items.get(row) as Item, { [column]: parsed.value })
        return undefined
      }}
      onSort={(column, details) => api.sortBy(column, { event: details.event })}
      onOpen={(row) => api.openItem(row)}
      className="dv-table"
      style={{ "--dv-cols": cols } as object}
    >
      <parts.Row value="header" className="dv-row dv-head">
        {model.columns.map((column, col) => (
          <parts.Header
            key={column.key}
            value={column.key}
            row={0}
            col={col}
            aria-sort={
              column.sort === "asc" ? "ascending" : column.sort === "desc" ? "descending" : "none"
            }
            aria-label={t("table.sortBy", { field: column.label })}
          >
            {column.label}
          </parts.Header>
        ))}
        {/* biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: the grid primitive owns focus; this header only names the Open column */}
        <div role="columnheader" aria-label={t("common.actions")} />
      </parts.Row>
      {model.rows.map((row) => {
        if (row.kind === "group") {
          return (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: a group row is a static label inside the grid primitive's rows
            <div key={`g-${row.key}`} role="row" className="dv-row dv-group">
              {/* biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: static group label, not a grid cell */}
              <div role="rowheader" aria-colspan={cols}>
                {row.label || t("common.noValue")} · {t("common.items", { n: row.count })}
                {state.aggregate.op === "count"
                  ? null
                  : ` · ${aggLabel}${formatAggregate(row.aggregate, locale)}`}
              </div>
            </div>
          )
        }
        rowIndex += 1
        const at = rowIndex
        const item = (row as TableItemRow).item
        return (
          <parts.Row key={row.id} value={row.id} className="dv-row">
            {model.columns.map((column, col) => {
              const id = cellId(row.id, column.key)
              return (
                <parts.Cell key={id} value={id} row={at} col={col}>
                  {(cell) =>
                    cell.editing ? (
                      <>
                        <parts.Input
                          aria-label={t("common.edit", {
                            field: fieldLabel(column.key, fields[column.key]),
                          })}
                        />
                        <parts.Error>{(error) => error.message}</parts.Error>
                      </>
                    ) : (
                      <CellValue field={column.key} item={item} />
                    )
                  }
                </parts.Cell>
              )
            })}
            <parts.Cell value={cellId(row.id, "")} row={at} col={model.columns.length}>
              {/* Out of the tab order: the grid has one stop, and Enter on the cell opens the item. */}
              <Button variant="ghost" size="xs" tabIndex={-1} onClick={() => api.openItem(row.id)}>
                {t("table.open", { item: row.id })}
              </Button>
            </parts.Cell>
          </parts.Row>
        )
      })}
    </parts.Root>
  )
}
