/** Board model (Q16): columns by one field, optional swimlanes by the shared `group` key. */
import { orderedKeys } from "./engine.ts"
import { type Fields, type Item, optionLabel, valueKey } from "./fields.ts"
import type { ViewState } from "./state.ts"

export interface BoardColumn {
  key: string
  label: string
  color?: string
}
export interface BoardLane {
  key: string
  label: string
  /** One list of items per column, in column order. */
  cells: Item[][]
}
export interface Board {
  columnKey: string | undefined
  laneKey: string | undefined
  columns: BoardColumn[]
  lanes: BoardLane[]
}

export function defaultColumnKey(fields: Fields): string | undefined {
  return Object.keys(fields).find((k) => fields[k]?.type === "select")
}

export function buildBoard(items: Item[], fields: Fields, state: ViewState): Board {
  const columnKey = state.columns ?? defaultColumnKey(fields)
  const laneKey = state.group
  const colValue = (i: Item): string => (columnKey ? valueKey(fields[columnKey], i[columnKey]) : "")
  const laneValue = (i: Item): string => (laneKey ? valueKey(fields[laneKey], i[laneKey]) : "")

  const seenColumns = new Set(items.map(colValue))
  const optionValues = (columnKey ? (fields[columnKey]?.options ?? []) : []).map((o) => o.value)
  const columnKeys = columnKey
    ? orderedKeys(fields, columnKey, [...optionValues, ...seenColumns])
    : [""]
  const columns = columnKeys.map((key) => {
    const color = columnKey
      ? fields[columnKey]?.options?.find((o) => o.value === key)?.color
      : undefined
    return {
      key,
      label: key === "" ? "" : optionLabel(fields[columnKey as string], key),
      ...(color ? { color } : {}),
    }
  })

  const laneKeys = laneKey ? orderedKeys(fields, laneKey, items.map(laneValue)) : [""]
  const lanes = laneKeys.map((key) => ({
    key,
    label: key === "" ? "" : optionLabel(fields[laneKey as string], key),
    cells: columns.map((c) => items.filter((i) => laneValue(i) === key && colValue(i) === c.key)),
  }))
  return { columnKey, laneKey, columns, lanes }
}

/** Separates lane and column in a list key. A control character no value can contain. */
const SEPARATOR = "\u001f"

/** The key of the list that holds the cards of one lane and column. */
export function boardListKey(lane: string, column: string): string {
  return `${lane}${SEPARATOR}${column}`
}

/** The lane and column a list key stands for. */
export function parseBoardListKey(key: string): { lane: string; column: string } {
  const at = key.indexOf(SEPARATOR)
  return { lane: key.slice(0, at), column: key.slice(at + 1) }
}

/** Every list of the board with the ids of its cards, in the order lists are navigated: lane by lane. */
export function boardLists(board: Board): Record<string, string[]> {
  const lists: Record<string, string[]> = {}
  for (const lane of board.lanes)
    board.columns.forEach((column, index) => {
      lists[boardListKey(lane.key, column.key)] = (lane.cells[index] as Item[]).map((i) =>
        String(i.id),
      )
    })
  return lists
}

/** The patch to send to `onItemChange` after a card is dropped on a column (and lane). */
export function boardPatch(
  board: Board,
  toColumn: string,
  toLane: string,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (board.columnKey) patch[board.columnKey] = toColumn === "" ? null : toColumn
  if (board.laneKey) patch[board.laneKey] = toLane === "" ? null : toLane
  return patch
}
