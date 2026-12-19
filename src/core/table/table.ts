/**
 * Table interaction (Q14): a grid of cells with one Tab stop, sortable headers and cells edited in place.
 * Built on `createGridFocus` and `createInlineEdit`. Row 0 is the header row, so sorting is a key
 * press on a header cell. The model layer builds the rows and parses what was typed.
 */
import {
  byCell,
  type ChangeDetails,
  createGridFocus,
  createInlineEdit,
  definePrimitive,
  dispatch,
  type GridCell,
  selects,
} from "@ui-sdk/core"

/** Separates the row id from the column in a cell id. A control character no id contains. */
const SEPARATOR = "\u001f"

/** The id of a cell: the row's item id and the column's field key. */
export function cellId(row: string, column: string): string {
  return `${row}${SEPARATOR}${column}`
}

/** The row and column a cell id stands for. */
export function parseCellId(id: string): { row: string; column: string } {
  const at = id.indexOf(SEPARATOR)
  return { row: id.slice(0, at), column: id.slice(at + 1) }
}

/** Why the table asks for a change. */
export type TableChangeReason = "header-press" | "cell-edit" | "imperative"

export type TableSortDetails = ChangeDetails<"header-press">

/**
 * The options `table` takes. A component takes them as props on its root.
 * @experimental
 */
export interface TableOptions {
  /** How many item rows there are, not counting the header row. */
  rows?: number
  /** How many columns there are. */
  cols?: number
  /** Names the table for screen readers. */
  label?: string
  /** The text a cell shows now, by cell id, put in the editor when editing starts. */
  read?: (id: string) => string
  /** Cells that can't be edited, by cell id. Every cell is editable by default. */
  readOnly?: (id: string) => boolean
  /**
   * Saves what was typed in a cell. Returns `undefined` when it went through, or the message to show
   * next to the editor, which then stays open.
   */
  onCellEdit?: (edit: { row: string; column: string; text: string }) => string | undefined
  /** Runs when a header is pressed, to sort by its column. */
  onSort?: (column: string, details: TableSortDetails) => void
  /** Runs when Enter is pressed on a cell that can't be edited, to open its item. */
  onOpen?: (row: string) => void
}

type TableState = {
  active: GridCell | null
  editing: string | null
  error: string | null
  rows: number
  cols: number
  label: string | undefined
}

/**
 * A table: arrows move between cells, Enter or typing edits a cell, Enter or Space on a header sorts.
 * @experimental
 */
export const table = definePrimitive({
  name: "table",
  options: {
    rows: "number",
    cols: "number",
    label: "string",
    read: "value",
    readOnly: "value",
    onCellEdit: "callback",
    onSort: "callback",
    onOpen: "callback",
  },
  state: (options: TableOptions): TableState => ({
    active: null,
    editing: null,
    error: null,
    rows: options.rows ?? 0,
    cols: options.cols ?? 0,
    label: options.label,
  }),
  sync: (options) => ({
    rows: options.rows ?? 0,
    cols: options.cols ?? 0,
    label: options.label,
  }),
  api: (context) => {
    const { store } = context
    const grid = createGridFocus<TableState>(context, {
      key: "active",
      rows: () => store.get().rows + 1,
      cols: () => store.get().cols,
    })
    const edit = createInlineEdit<TableState>(context, {
      key: "editing",
      value: (id) => context.options().read?.(id) ?? "",
      disabled: (id) => context.options().readOnly?.(id) ?? false,
      commit: (id, text) => {
        const message = context.options().onCellEdit?.({ ...parseCellId(id), text })
        store.set({ error: message ?? null })
        return message === undefined
      },
    })
    return {
      grid,
      edit,
      /** Sorts by a column, as a press on its header does. */
      sortBy: (column: string, details: { event?: Event } = {}): void => {
        dispatch(context, "onSort", column, { reason: "header-press", event: details.event })
      },
      /** Opens the item of a row. */
      open: (row: string): void => context.options().onOpen?.(row),
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "The cells handle them." },
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-rowcount": String(state.rows + 1),
        "aria-colcount": String(state.cols),
      }),
    }),
    row: slot<{ value: string }>({ role: "row", props: { value: "string" } }),
    header: slot<{ value: string; row: number; col: number }>({
      role: "columnheader",
      props: { value: "string", row: "number", col: "number" },
      selects: selects({ active: byCell }),
      attrs: (state, { props, api }) => ({
        tabindex: api.grid.tabIndex(state, props),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, key }) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            api.sortBy(key, { event })
            return true
          }
          return api.grid.keydown(event)
        },
        pointerdown: (event, { api, props }) =>
          api.grid.focus(props, { reason: "item-press", event }),
        click: (event, { api, key }) => api.sortBy(key, { event }),
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
    cell: slot<{ value: string; row: number; col: number }, { editing: boolean }>({
      role: "gridcell",
      focus: "tab-stop",
      keys: ["Enter", "F2", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"],
      props: { value: "string", row: "number", col: "number" },
      selects: selects({ active: byCell }),
      state: (state, { props, api }) => ({ editing: api.edit.editing(state) === props.value }),
      attrs: (state, { props, api }) => ({
        tabindex: api.grid.tabIndex(state, props),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
        "data-editing": api.edit.editing(state) === props.value ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api, props, store }) => {
          if (event.target !== el || store.get().editing) return false
          if (api.edit.keydown(event, props.value)) return true
          if (event.key !== "Enter") return api.grid.keydown(event)
          api.open(parseCellId(props.value).row)
          return true
        },
        // Inside the editor, the pointer belongs to the text: it places the caret and selects words.
        dblclick: (event, { api, props, store }) => {
          if (store.get().editing !== props.value) api.edit.dblclick(event, props.value)
        },
        pointerdown: (event, { api, props, store }) => {
          if (store.get().editing !== props.value)
            api.grid.focus(props, { reason: "item-press", event })
        },
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
    input: slot({
      present: (state, { api }) => api.edit.editing(state) !== null,
      role: "textbox",
      focus: "native",
      keys: ["Enter", "Escape", "Tab"],
      attrs: (state) => ({
        "aria-invalid": state.error ? "true" : undefined,
        "aria-errormessage": state.error ? "table-error" : undefined,
      }),
      on: {
        keydown: (event, { api }) => api.edit.inputKeydown(event),
        focusout: (event, { api }) => api.edit.end("focus-out", event),
      },
      bind: (el, { api }) => api.edit.bindInput(el as HTMLInputElement),
    }),
    error: slot<Record<never, never>, { message: string | null }>({
      present: (state) => state.editing !== null && state.error !== null,
      state: (state) => ({ message: state.error }),
      role: "alert",
      attrs: () => ({ id: "table-error" }),
    }),
  }),
  agent: { actions: ["sortBy", "open"] },
})
