"use client"

import { createParts } from "@ui-sdk/react/primitive"
import {
  ArrowDownWideNarrowIcon,
  ArrowUpNarrowWideIcon,
  EllipsisIcon,
  Rows2Icon,
  TableColumnsSplitIcon,
} from "lucide-react"
import { Fragment, type ReactNode, useEffect, useId, useMemo } from "react"
/** Table layout (Q14): the `table` primitive rendered as a grid, with groups, sort headers and cells edited in place. */
import { Button } from "@/components/ui/button"
import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cellId, parseCellId, table } from "../core/table/table"
import { type FieldDef, fieldLabel, type Item, titleField, valueKey } from "../model/fields"
import { toggleFilter } from "../model/query"
import { buildTable, cellText, isEditable, parseCell, type TableRow } from "../model/table"
import { Choices, choicesId } from "./choices"
import { ColumnMenu } from "./column-menu"
import { GroupLine } from "./group-line"
import { RowMenu } from "./row-menu"
import { useMenus } from "./use-menus"
import { useVirtualRows } from "./use-virtual-rows"
import { useViewer } from "./viewer"

const parts = createParts(table, {
  root: "div",
  row: "div",
  header: "div",
  group: "div",
  cell: "div",
  input: "input",
  error: "div",
})

/** The header is one item row. */
const ROWS = { first: 50, item: 37, group: 41, head: 37 }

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

/** How many rows from the end of the table the next page is asked for. */
const NEAR = 10

export function TableView(): ReactNode {
  const { fields, state, result, t, api, save, refuse, editable, pages } = useViewer()
  const model = useMemo(() => buildTable(result, fields, state), [result, fields, state])
  const listId = `${useId()}-`
  const menuOf = useMenus()
  const rowMenuOf = useMenus()
  const virtual = useVirtualRows(model.rows, ROWS)
  const items = useMemo(
    () => new Map(model.rows.flatMap((r) => (r.kind === "item" ? [[r.id, r.item] as const] : []))),
    [model],
  )
  const cols = model.columns.length + 1
  // Near the end of the rows there are, the next page is asked for.
  const nearEnd = (virtual.shown.at(-1)?.index ?? 0) >= model.rows.length - NEAR
  const wanted = pages?.hasMore && !pages.loading && !pages.error && nearEnd
  const loadMore = pages?.loadMore
  const loaded = result.items.length
  // Also after each page: a fast one arrives without a render that says it was on its way.
  // A tick later: on its first pass the table renders more rows than it turns out to show.
  useEffect(() => {
    if (!(wanted && loaded)) return
    const timer = setTimeout(() => loadMore?.())
    return () => clearTimeout(timer)
  }, [wanted, loaded, loadMore])
  const track = (key: string): string =>
    key === titleField(fields)
      ? "minmax(min(18rem, 40%), 3fr)"
      : (TRACKS[fields[key]?.type as FieldDef["type"]] ?? "minmax(min(10rem, 38%), 1fr)")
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
          const item = items.get(row) as Item
          const patch = { [column]: parsed.value }
          // Said in the cell, which keeps what was typed.
          const refused = refuse(item, patch)
          if (refused) return refused
          void save(item, patch)
          return undefined
        }}
        onSort={(column, details) => {
          if (fields[column]?.sortable !== false) api.sortBy(column, { event: details.event })
        }}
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
              aria-label={
                fields[column.key]?.sortable === false
                  ? column.label
                  : t("table.sortBy", { field: column.label })
              }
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
          <div role="columnheader">
            <span className="sr-only">{t("common.actions")}</span>
          </div>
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
                    <GroupLine
                      color={color}
                      label={row.label}
                      count={row.count}
                      aggregate={row.aggregate}
                      spread={row.spread}
                    />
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
                              list={choicesId(fields[column.key], `${listId}${column.key}`)}
                            />
                            <Choices def={fields[column.key]} id={`${listId}${column.key}`} />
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
