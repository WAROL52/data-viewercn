/**
 * Table interaction (Q14): a grid of cells with one Tab stop, sortable headers and cells edited in place.
 * Built on `createGridFocus` and `createInlineEdit`. Row 0 is the header row, so sorting is a key
 * press on a header cell. The model layer builds the rows and parses what was typed.
 */
import {
  byCell,
  type ChangeDetails,
  createFocusRecovery,
  createGridFocus,
  createInlineEdit,
  definePrimitive,
  dispatch,
  type GridCell,
  type GridFocus,
  selects,
} from "@ui-sdk/core"

/** Separates the row id from the column in a cell id. A control character no id contains. */
const SEPARATOR = "\u001f"

/**
 * The id of a cell: the row's item id and the column's field key. Give its place too when rows or
 * columns can move: the cell that moved is then a new one. UI SDK rechecks every part of a grid when
 * one part's props change, which a few hundred moved rows would turn into seconds of blocked page.
 */
export function cellId(row: string, column: string, place?: GridCell): string {
  const id = `${row}${SEPARATOR}${column}`
  return place ? `${id}${SEPARATOR}${place.row}:${place.col}` : id
}

/** The row and column a cell id stands for. */
export function parseCellId(id: string): { row: string; column: string } {
  const [row = "", column = ""] = id.split(SEPARATOR)
  return { row, column }
}

/** Why the table asks for a change. */
export type TableChangeReason = "header-press" | "cell-edit" | "imperative"

export type TableSortDetails = ChangeDetails<"header-press">

/** The column menu button inside a header: what happens on it is not a press on the header. */
const inMenu = (event: Event): boolean =>
  (event.target as Element).closest("[data-header-menu]") !== null

/** What to do with a group: `all` asks the same of every group. */
export interface TableGroupChange {
  open: boolean
  all: boolean
}

/**
 * Moves in the grid, then brings the cell wholly into view: a browser leaves one that shows in part,
 * even under a pinned column. The first and last columns are pinned, and always show.
 */
function move(cols: number, grid: GridFocus, event: KeyboardEvent): boolean {
  // Where the key was pressed, which gives the page the grid is in.
  const { ownerDocument } = event.target as Element
  const moved = grid.keydown(event)
  const at = moved ? grid.active() : null
  if (at && at.row > 0 && at.col > 0 && at.col < cols - 1)
    ownerDocument.activeElement?.scrollIntoView({ block: "nearest", inline: "nearest" })
  return moved
}

/** A table that got shorter may have lost the active row: then the first cell takes the Tab stop. */
const within = <State extends { active: GridCell | null; rows: number }>(state: State): State =>
  state.active && state.active.row > state.rows ? { ...state, active: null } : state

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
  /** Runs when a header asks for its column menu, by keyboard (Alt+ArrowDown). */
  onHeaderMenu?: (column: string, details: TableSortDetails) => void
  /** Whether a row is a group header: one cell across the table, which the arrows reach from the first column. */
  isGroup?: (row: number) => boolean
  /** Runs before focus moves to a row, which a long table may not have rendered. 0 is the first one. */
  onReveal?: (index: number) => void
  /** Runs when the active cell changes row, -1 for the header. */
  onActiveRow?: (index: number) => void
  /** Runs when a group header is pressed, to open or close its group, or every group with Shift. */
  onGroupToggle?: (group: string, change: TableGroupChange) => void
  /** Cells that Enter opens although they can be edited, by cell id: F2 or typing edits them. */
  opensOnEnter?: (id: string) => boolean
  /** Runs when Enter is pressed on a cell that opens, or that can't be edited. */
  onOpen?: (row: string, at: { column: string; event?: Event }) => void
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
    onHeaderMenu: "callback",
    isGroup: "value",
    onReveal: "callback",
    onActiveRow: "callback",
    onGroupToggle: "callback",
    opensOnEnter: "value",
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
      // The header is row 0, and always rendered.
      reveal: (cell) => {
        if (cell.row > 0) context.options().onReveal?.(cell.row - 1)
      },
      onMove: (cell) => context.options().onActiveRow?.(cell.row - 1),
      disabled: (cell) => cell.col > 0 && (context.options().isGroup?.(cell.row) ?? false),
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
    // A cell that moved is a new one: focus follows it there, or stays at its place if it left.
    const recovery = createFocusRecovery<{ value: string; row: number; col: number }>({
      fallback: (lost) => {
        const was = parseCellId(lost.key)
        const cells = [...context.parts()].filter((part) => part.el && "col" in part.props)
        const found =
          cells.find((part) => {
            const now = parseCellId((part.props as { value: string }).value)
            return now.row === was.row && now.column === was.column
          }) ??
          cells.find((part) => {
            const { row, col } = part.props as GridCell
            return row === lost.props.row && col === lost.props.col
          })
        if (!found) return undefined
        const { row, col } = found.props as GridCell
        store.set({ active: { row, col } })
        return found.el as HTMLElement
      },
    })
    return {
      grid,
      recovery,
      edit,
      /** Sorts by a column, as a press on its header does. */
      sortBy: (column: string, details: { event?: Event } = {}): void => {
        dispatch(context, "onSort", column, { reason: "header-press", event: details.event })
      },
      /** Asks for the menu of a column. */
      columnMenu: (column: string, details: { event?: Event } = {}): void => {
        dispatch(context, "onHeaderMenu", column, { reason: "header-press", event: details.event })
      },
      /** Opens or closes a group, or every group. */
      toggleGroup: (group: string, change: { open: boolean; all?: boolean }): void => {
        context.options().onGroupToggle?.(group, { open: change.open, all: change.all ?? false })
      },
      /** Whether Enter opens a cell rather than edit it. */
      opensOnEnter: (id: string): boolean => context.options().opensOnEnter?.(id) ?? false,
      /** Opens what a cell of a row opens: its item, or what the column stands for. */
      open: (row: string, column = "", details: { event?: Event } = {}): void =>
        context.options().onOpen?.(row, { column, event: details.event }),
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
        tabindex: api.grid.tabIndex(within(state), props),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
        "aria-keyshortcuts": "Alt+ArrowDown",
      }),
      on: {
        keydown: (event, { api, key }) => {
          if (inMenu(event)) return false
          if (event.key === "ArrowDown" && event.altKey) {
            event.preventDefault()
            api.columnMenu(key, { event })
            return true
          }
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            api.sortBy(key, { event })
            return true
          }
          return api.grid.keydown(event)
        },
        pointerdown: (event, { api, props }) => {
          if (!inMenu(event)) api.grid.focus(props, { reason: "item-press", event })
        },
        click: (event, { api, key }) => {
          if (!inMenu(event)) api.sortBy(key, { event })
        },
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
    group: slot<{ value: string; row: number; col: number; expanded: boolean }>({
      role: "rowheader",
      focus: "tab-stop",
      keys: ["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"],
      props: { value: "string", row: "number", col: "number", expanded: "boolean" },
      selects: selects({ active: byCell }),
      attrs: (state, { props, api }) => ({
        tabindex: api.grid.tabIndex(within(state), props),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
        "aria-expanded": String(props.expanded),
        "aria-colspan": String(state.cols),
      }),
      on: {
        keydown: (event, { api, props, key }) => {
          const toggle = event.key === "Enter" || event.key === " "
          // As in a tree: ArrowLeft closes an open group, ArrowRight opens a closed one.
          if (toggle || event.key === (props.expanded ? "ArrowLeft" : "ArrowRight")) {
            event.preventDefault()
            api.toggleGroup(key, { open: !props.expanded, all: event.shiftKey })
            return true
          }
          return api.grid.keydown(event)
        },
        pointerdown: (event, { api, props }) =>
          api.grid.focus(props, { reason: "item-press", event }),
        click: (event, { api, props, key }) =>
          api.toggleGroup(key, { open: !props.expanded, all: event.shiftKey }),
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
        tabindex: api.grid.tabIndex(within(state), props),
        "data-active": api.grid.isActive(state, props) ? "" : undefined,
        "data-editing": api.edit.editing(state) === props.value ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api, props, store }) => {
          if (store.get().editing) return false
          // A button in the cell takes its own Enter and Space; the arrows still move from it.
          if (event.target !== el) return move(store.get().cols, api.grid, event)
          const opens = event.key === "Enter" && api.opensOnEnter(props.value)
          if (!opens && api.edit.keydown(event, props.value)) return true
          if (event.key !== "Enter") return move(store.get().cols, api.grid, event)
          event.preventDefault()
          const { row, column } = parseCellId(props.value)
          api.open(row, column, { event })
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
      bind: (el, part) => {
        const unbind = part.api.grid.bind(el, part.props)
        const release = part.api.recovery.bind(el, part)
        return () => {
          unbind()
          release()
        }
      },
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
  agent: { actions: ["sortBy", "toggleGroup", "open"] },
})
