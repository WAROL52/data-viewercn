/** Board model (Q16): columns by one field, optional swimlanes by the shared `group` key. */
import { orderedKeys } from "./engine.ts"
import { type Fields, type Item, optionLabel, titleField, valueKey } from "./fields.ts"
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
  /** The columns shown. */
  columns: BoardColumn[]
  /** Every column of the column field, hidden or not. */
  options: BoardColumn[]
  lanes: BoardLane[]
}

/** The fields on a card: the ones chosen, or the first two that say something short. */
export function cardFieldKeys(fields: Fields, state: ViewState): string[] {
  const column = state.columns ?? defaultColumnKey(fields)
  const title = titleField(fields)
  if (state.cardFields) return state.cardFields.filter((k) => k !== title)
  return Object.keys(fields)
    .filter((k) => k !== column && fields[k]?.type !== "text")
    .slice(0, 2)
}

export function defaultColumnKey(fields: Fields): string | undefined {
  return Object.keys(fields).find((k) => fields[k]?.type === "select")
}

export function buildBoard(
  items: Item[],
  fields: Fields,
  state: ViewState,
  /** What a server counted over items it has not all sent: they make lanes and columns too. */
  counted: { groups?: { key: string }[] | null; columns?: { key: string }[] | undefined } = {},
): Board {
  const columnKey = state.columns ?? defaultColumnKey(fields)
  const laneKey = state.group
  const colValue = (i: Item): string => (columnKey ? valueKey(fields[columnKey], i[columnKey]) : "")
  const laneValue = (i: Item): string => (laneKey ? valueKey(fields[laneKey], i[laneKey]) : "")

  const seenColumns = new Set([
    ...items.map(colValue),
    ...(counted.columns ?? []).map((c) => c.key),
  ])
  const optionValues = (columnKey ? (fields[columnKey]?.options ?? []) : []).map((o) => o.value)
  const columnKeys = columnKey
    ? orderedKeys(fields, columnKey, [...optionValues, ...seenColumns])
    : [""]
  const options = columnKeys.map((key) => {
    const color = columnKey
      ? fields[columnKey]?.options?.find((o) => o.value === key)?.color
      : undefined
    return {
      key,
      label: key === "" ? "" : optionLabel(fields[columnKey as string], key),
      ...(color ? { color } : {}),
    }
  })

  // The order the view asks for first, then the columns it does not name, as the field has them.
  const place = (column: BoardColumn): number => {
    const at = state.columnOrder?.indexOf(column.key) ?? -1
    return at === -1 ? options.length : at
  }
  options.sort((a, b) => place(a) - place(b))
  const columns = options.filter((c) => !state.hidden?.includes(c.key))

  const held = [...items.map(laneValue), ...(counted.groups ?? []).map((g) => g.key)]
  const laneKeys = laneKey ? orderedKeys(fields, laneKey, held) : [""]
  const lanes = laneKeys.map((key) => ({
    key,
    label: key === "" ? "" : optionLabel(fields[laneKey as string], key),
    cells: columns.map((c) => items.filter((i) => laneValue(i) === key && colValue(i) === c.key)),
  }))
  return { columnKey, laneKey, columns, options, lanes }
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
