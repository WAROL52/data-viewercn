"use client"

import { createParts } from "@ui-sdk/react/primitive"
import {
  ArrowDownWideNarrowIcon,
  ArrowUpNarrowWideIcon,
  ChevronRightIcon,
  EllipsisIcon,
  Rows2Icon,
  TableColumnsSplitIcon,
} from "lucide-react"
import { Fragment, type ReactNode, useMemo } from "react"
/** Table layout (Q14): the `table` primitive rendered as a grid, with groups, sort headers and cells edited in place. */
import { Button } from "@/components/ui/button"
import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cellId, parseCellId, table } from "../core/table/table.ts"
import { type FieldDef, fieldLabel, type Item, titleField, valueKey } from "../model/fields.ts"
import { toggleFilter } from "../model/query.ts"
import {
  buildTable,
  cellText,
  formatAggregate,
  type GroupShare,
  isEditable,
  parseCell,
  type TableRow,
} from "../model/table.ts"
import { ColumnMenu, useMenus } from "./column-menu.tsx"
import { RowMenu } from "./row-menu.tsx"
import { useTableRows } from "./use-table-rows.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(table, {
  root: "div",
  row: "div",
  header: "div",
  group: "div",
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
  const title = titleField(fields)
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

/** How the items of a group spread over another field: a bar, and the same counts in words. */
function Spread({ field, shares }: { field: string; shares: GroupShare[] }): ReactNode {
  const { fields, t } = useViewer()
  // A value without a color of its own gets a step of gray: its place among the values keeps it.
  // A choice field, so it has options.
  const order = (fields[field] as Required<FieldDef>).options.map((o) => o.value)
  const tint = (share: GroupShare) => {
    const step = 85 - 22 * (Math.max(order.indexOf(share.value), 0) % 3)
    const color =
      share.color ?? `color-mix(in oklab, var(--foreground) ${step}%, var(--background))`
    return { "--dv-color": color }
  }
  return (
    <span data-slot="dv-breakdown">
      <span data-slot="dv-spread" aria-hidden="true">
        {shares.map((share) => (
          <span key={share.value} style={{ ...tint(share), flexGrow: share.count }} />
        ))}
      </span>
      <span data-slot="dv-legend">
        <span data-slot="dv-legend-field">{fieldLabel(field, fields[field])}</span>
        {shares.map((share) => (
          <span key={share.value} data-type="select" style={tint(share) as object}>
            {share.label || t("common.noValue")} {share.count}
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * A column's width, by what it holds: fixed, so it doesn't move as rows scroll in and out. On a
 * narrow screen none is wider than what is left between the pinned first and last columns.
 */
const TRACKS: Partial<Record<FieldDef["type"], string>> = {
  number: "minmax(min(8rem, 38%), 0.5fr)",
  boolean: "minmax(min(8rem, 38%), 0.5fr)",
  date: "minmax(min(9rem, 38%), 0.7fr)",
  select: "minmax(min(11rem, 38%), 1fr)",
}

export function TableView(): ReactNode {
  const { fields, state, result, t, locale, api, commit, editable } = useViewer()
  const model = useMemo(() => buildTable(result, fields, state), [result, fields, state])
  const menuOf = useMenus()
  const rowMenuOf = useMenus()
  const virtual = useTableRows(model.rows)
  const items = useMemo(
    () => new Map(model.rows.flatMap((r) => (r.kind === "item" ? [[r.id, r.item] as const] : []))),
    [model],
  )
  const cols = model.columns.length + 1
  const track = (key: string): string =>
    key === titleField(fields)
      ? "minmax(min(18rem, 40%), 3fr)"
      : (TRACKS[fields[key]?.type as FieldDef["type"]] ?? "minmax(min(10rem, 38%), 1fr)")
  const aggLabel = state.aggregate.op === "count" ? "" : `${t(`agg.${state.aggregate.op}`)}: `
  const groups = result.groups?.map((g) => g.key) ?? []
  return (
    <>
      <parts.Root
        rows={model.rows.length}
        isGroup={(row) => model.rows[row - 1]?.kind === "group"}
        onGroupToggle={(group, { open, all }) => {
          const closed = state.closed ?? []
          const others = closed.filter((key) => key !== group)
          if (all) api.setClosed(open ? [] : groups)
          else api.setClosed(open ? others : [...others, group])
        }}
        cols={cols}
        label={t("table.label")}
        read={(id) => {
          const { row, column } = parseCellId(id)
          return valueKey(fields[column], (items.get(row) as Item)[column])
        }}
        data-lines={state.lines ?? "rows"}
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
        opensOnEnter={(id) => parseCellId(id).column === titleField(fields)}
        onOpen={(row, { column, event }) => {
          // The last column stands for the actions of the row.
          if (column === "") void rowMenuOf(row).open({ anchor: event?.target as Element })
          else void api.openItem(row)
        }}
        onHeaderMenu={(column, details) =>
          void menuOf(column).open({ anchor: details.event?.target as Element })
        }
        className="dv-table"
        onReveal={virtual.reveal}
        onActiveRow={virtual.setActive}
        ref={virtual.scroller}
        style={
          {
            "--dv-template": [...model.columns.map((c) => track(c.key)), "3.5rem"].join(" "),
            height: virtual.height,
          } as object
        }
      >
        <parts.Row value="header" aria-rowindex={1} className="dv-row dv-head">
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
              <span className="truncate">{column.label}</span>
              <span data-slot="dv-column-state" className="ms-auto flex items-center gap-1 ps-3">
                {column.sort === "asc" ? <ArrowUpNarrowWideIcon aria-hidden="true" /> : null}
                {column.sort === "desc" ? <ArrowDownWideNarrowIcon aria-hidden="true" /> : null}
                {state.group === column.key ? <Rows2Icon aria-hidden="true" /> : null}
                {state.slice === column.key ? <TableColumnsSplitIcon aria-hidden="true" /> : null}
              </span>
              {/* Out of the tab order: Alt+ArrowDown on the header opens the same menu. */}
              <DropdownMenuTrigger
                controller={menuOf(column.key)}
                data-header-menu=""
                tabIndex={-1}
                aria-label={t("column.options", { field: column.label })}
                render={<Button variant="ghost" size="icon-xs" />}
              >
                <EllipsisIcon aria-hidden="true" />
              </DropdownMenuTrigger>
            </parts.Header>
          ))}
          {/* biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: the grid primitive owns focus; this header only names the Open column */}
          <div role="columnheader" aria-label={t("common.actions")} />
        </parts.Row>
        {virtual.shown.map(({ index, gap }) => {
          const row = model.rows[index] as TableRow
          // Where the row is in the grid: the header is the first.
          const at = index + 1
          const before =
            gap > 0 ? <div aria-hidden="true" data-slot="dv-gap" style={{ height: gap }} /> : null
          if (row.kind === "group") {
            const color = fields[state.group as string]?.options?.find(
              (o) => o.value === row.key,
            )?.color
            return (
              <Fragment key={`g-${row.key}`}>
                {before}
                <parts.Row
                  value={`g-${row.key}`}
                  ref={virtual.measure(index)}
                  aria-rowindex={at + 1}
                  data-passed={index < virtual.current ? "" : undefined}
                  className="dv-row dv-group"
                >
                  <parts.Group value={row.key} row={at} col={0} expanded={!row.closed}>
                    <span data-slot="dv-group-line">
                      <ChevronRightIcon aria-hidden="true" data-slot="dv-chevron" />
                      <span
                        data-type={color ? "select" : undefined}
                        style={color ? ({ "--dv-color": color } as object) : undefined}
                      >
                        {row.label || t("common.noValue")}
                      </span>
                      <span data-slot="dv-group-badge">{t("common.items", { n: row.count })}</span>
                      {state.aggregate.op === "count" ? null : (
                        <span data-slot="dv-group-badge">
                          {aggLabel}
                          {formatAggregate(row.aggregate, locale)}
                        </span>
                      )}
                      {row.spread === undefined ? null : (
                        <Spread field={row.spread.field} shares={row.spread.shares} />
                      )}
                    </span>
                  </parts.Group>
                </parts.Row>
              </Fragment>
            )
          }
          const item = row.item
          return (
            <Fragment key={row.id}>
              {before}
              <parts.Row
                value={row.id}
                ref={virtual.measure(index)}
                aria-rowindex={at + 1}
                className="dv-row"
              >
                {model.columns.map((column, col) => {
                  const id = cellId(row.id, column.key, { row: at, col })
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
                        ) : column.key === titleField(fields) ? (
                          <Button
                            variant="ghost"
                            size="xs"
                            tabIndex={-1}
                            className="-mx-2 h-auto w-full justify-start py-0 text-sm font-normal hover:underline"
                            onClick={() => api.openItem(row.id)}
                          >
                            <CellValue field={column.key} item={item} />
                          </Button>
                        ) : (
                          <CellValue field={column.key} item={item} />
                        )
                      }
                    </parts.Cell>
                  )
                })}
                <parts.Cell
                  key={cellId(row.id, "", { row: at, col: model.columns.length })}
                  value={cellId(row.id, "", { row: at, col: model.columns.length })}
                  row={at}
                  col={model.columns.length}
                >
                  {/* Out of the tab order: the grid has one stop, and Enter on the cell opens the menu. */}
                  <DropdownMenuTrigger
                    controller={rowMenuOf(row.id)}
                    tabIndex={-1}
                    aria-label={t("table.actions", { item: row.id })}
                    render={<Button variant="ghost" size="icon-xs" />}
                  >
                    <EllipsisIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                </parts.Cell>
              </parts.Row>
            </Fragment>
          )
        })}
        {virtual.rest > 0 ? (
          <div aria-hidden="true" data-slot="dv-gap" style={{ height: virtual.rest }} />
        ) : null}
      </parts.Root>
      {/* Outside the grid, so the keys pressed in a menu don't move its cells. */}
      {virtual.shown.map(({ index }) => {
        const row = model.rows[index] as TableRow
        return row.kind === "item" ? (
          <RowMenu key={row.id} item={row.item} controller={rowMenuOf(row.id)} />
        ) : null
      })}
      {model.columns.map((column) => (
        <ColumnMenu key={column.key} column={column.key} controller={menuOf(column.key)} />
      ))}
    </>
  )
}
