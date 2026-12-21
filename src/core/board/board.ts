/**
 * Board interaction (Q16): cards in lists, moved between lists by pointer, keyboard or agent.
 * Built on `createTransfer`. A list is one lane and one column; the model layer names them
 * (`boardListKey`) and turns a move into an item patch (`boardPatch`).
 */
import {
  type ChangeDetails,
  createChange,
  createReorder,
  createRovingFocus,
  createTransfer,
  definePrimitive,
  type ReorderDraft,
  selects,
  spatialMove,
  type TransferDraft,
  type TransferLists,
  type TransferMessage,
  transferMessage,
} from "@ui-sdk/core"

const onControl = (event: Event): boolean =>
  (event.target as Element).closest("[data-no-drag]") !== null

const inMenuButton = (event: Event): boolean =>
  (event.target as Element).closest("[data-card-menu]") !== null

/** Why the cards changed list. */
export type BoardChangeReason = "drag" | "move-key" | "imperative"

export type BoardChangeDetails = ChangeDetails<BoardChangeReason> & {
  /** The card that moved. */
  key: string
  from: string
  to: string
  index: number
}

/**
 * The options `board` takes. A component takes them as props on its root.
 * @experimental
 */
export interface BoardOptions {
  /** The card ids of every list. Pass them to control the board. */
  lists?: TransferLists
  /** The lists at first, when uncontrolled. */
  defaultLists?: TransferLists
  /** Runs when a card wants to change list. `details.cancel()` refuses it. */
  onListsChange?: (lists: TransferLists, details: BoardChangeDetails) => void
  /** The column keys in order. Pass them to control the order. */
  columns?: string[]
  /** The order of the columns at first, when uncontrolled. */
  defaultColumns?: string[]
  /** Runs when a column wants to move. `details.cancel()` refuses it. */
  onColumnsChange?: (columns: string[], details: ColumnChangeDetails) => void
  /**
   * Runs each change to the column order while one is carried; call `commit` before returning. In
   * React, pass it to `flushSync`, so a dragged column is placed against the new layout.
   */
  columnStep?: (commit: () => void) => void
  /** What each column is called, by key. */
  columnLabels?: Record<string, string>
  /** Runs when a card is pressed or Enter is pressed on it while it is not picked up. */
  onOpen?: (id: string) => void
  /** Runs on Shift+F10 or the context menu key, to show what can be done with a card. */
  onMenu?: (id: string, details: { event: Event }) => void
  /** The lists in the order Left and Right go through them. */
  order?: string[]
  /** What each card is called, by id. */
  labels?: Record<string, string>
  /** What each list is called, by list key. */
  listLabels?: Record<string, string>
  /** Names the board for screen readers. */
  label?: string
  /** The sentences screen readers hear for each step. Defaults to English. */
  message?: (message: TransferMessage) => string
  /** Cards that can't be moved. */
  readOnly?: boolean
}

/** Why the columns changed order. */
export type ColumnChangeDetails = ChangeDetails<BoardChangeReason>

type BoardState = {
  columns: string[]
  movingColumn: ReorderDraft | null
  columnLabels: Record<string, string>
  lists: TransferLists
  focused: string | null
  moving: TransferDraft | null
  labels: Record<string, string>
  listLabels: Record<string, string>
  label: string | undefined
  readOnly: boolean
  /** Whether cards have a menu. */
  menus: boolean
}

/**
 * A board: lists hold cards. Space picks a card up, the arrows carry it between lists,
 * Space drops it and Escape puts it back. Cards keep their place in a list: only the
 * list a card is in can change, because the view's sort decides the order.
 * @experimental
 */
export const board = definePrimitive({
  name: "board",
  options: {
    lists: "value",
    defaultLists: "value",
    onListsChange: "callback",
    columns: "value",
    defaultColumns: "value",
    onColumnsChange: "callback",
    columnLabels: "value",
    columnStep: "callback",
    onOpen: "callback",
    onMenu: "callback",
    order: "value",
    labels: "value",
    listLabels: "value",
    label: "string",
    message: "value",
    readOnly: "boolean",
  },
  controlled: ["lists", "columns"],
  state: (options: BoardOptions): BoardState => ({
    columns: options.columns ?? options.defaultColumns ?? [],
    movingColumn: null,
    columnLabels: options.columnLabels ?? {},
    lists: options.lists ?? options.defaultLists ?? {},
    focused: null,
    moving: null,
    labels: options.labels ?? {},
    listLabels: options.listLabels ?? {},
    label: options.label,
    readOnly: options.readOnly ?? false,
    menus: options.onMenu !== undefined,
  }),
  sync: (options) => ({
    ...(options.lists === undefined ? {} : { lists: options.lists }),
    ...(options.columns === undefined ? {} : { columns: options.columns }),
    columnLabels: options.columnLabels ?? {},
    labels: options.labels ?? {},
    listLabels: options.listLabels ?? {},
    label: options.label,
    readOnly: options.readOnly ?? false,
    menus: options.onMenu !== undefined,
  }),
  api: (context) => {
    const change = createChange(context)
    const roving = createRovingFocus<BoardState, { value: string }>(context, {
      slot: "card",
      key: "focused",
      move: spatialMove(),
    })
    const transfer = createTransfer<BoardState>(context, {
      key: "lists",
      draft: "moving",
      // The sort of the view decides the order inside a list, so only a change of list is a move.
      set: (value, details) => details.from !== details.to && change("lists", value, details),
      order: () => context.options().order ?? Object.keys(context.store.get().lists),
      disabled: () => context.store.get().readOnly,
      label: (key) => context.store.get().labels[key],
      listLabel: (list) => context.store.get().listLabels[list],
      message: (m) => (context.options().message ?? transferMessage)(m),
      createAutoScroll: false,
    })
    const reorder = createReorder<BoardState>(context, {
      slot: "column",
      key: "columns",
      draft: "movingColumn",
      orientation: () => "horizontal",
      step: (commit) => {
        const { columnStep } = context.options()
        if (columnStep) columnStep(commit)
        else commit()
      },
      set: (value, details) => change("columns", value, details),
      label: (key) => context.store.get().columnLabels[key],
    })
    return {
      roving,
      transfer,
      reorder,
      /** Puts a column at a place, counting from 0, as a menu or an agent does. */
      moveColumn: (key: string, index: number): boolean => reorder.move(key, index),
      /** Moves a card to a list at once, for a menu or an agent. */
      move: (id: string, list: string, index = 0): boolean => transfer.move(id, list, index),
      /** Opens a card. */
      open: (id: string): void => context.options().onOpen?.(id),
      /** Shows the menu of a card, if the board has one. */
      menu: (id: string, details: { event: Event }): boolean => {
        const { onMenu } = context.options()
        onMenu?.(id, details)
        return onMenu !== undefined
      },
    }
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      role: "group",
      // The order to show, which follows a column while it is carried.
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
      attrs: (state) => ({ "aria-label": state.label }),
    }),
    // The head of a column, which carries it to another place.
    column: slot<{ value: string }>({
      role: "group",
      props: { value: "string" },
      attrs: (state, { key, api }) => ({
        "aria-label": state.columnLabels[key] ?? key,
        tabindex: "0",
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
      }),
      on: {
        // A control on the head, marked data-no-drag, keeps its keys and its presses.
        keydown: (event, { el, api, key }) =>
          event.target === el && api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) =>
          !onControl(event) && api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    list: slot<{ value: string }>({
      role: "listbox",
      keys: { none: "The cards handle them." },
      props: { value: "string" },
      attrs: (state, { key }) => ({
        "aria-label": state.listLabels[key] ?? key,
        "aria-orientation": "vertical",
      }),
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    card: slot<{ value: string }>({
      role: "option",
      focus: "roving",
      props: { value: "string" },
      selects: selects({ focused: ({ key }) => [key, null] }),
      attrs: (state, part) => ({
        "aria-selected": String(part.api.transfer.moving(state, part.key)),
        "aria-keyshortcuts": state.menus ? "Shift+F10" : undefined,
        "aria-label": state.labels[part.key],
        tabindex: part.api.roving.tabIndex(state, part),
        "data-dragging": part.api.transfer.dragging(state, part.key) ? "" : undefined,
        style: "touch-action:none;user-select:none",
      }),
      // The card's own button, marked data-card-menu, is not a press on the card.
      press: ({ api, key }, event) => {
        if (!inMenuButton(event as Event)) api.open(key)
      },
      on: {
        keydown: (event, { el, api, key, store }) => {
          if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
            if (!api.menu(key, { event })) return false
            event.preventDefault()
            return true
          }
          // Enter opens, unless the card is picked up and Enter drops it. Space picks it up.
          if (event.key === "Enter" && !store.get().moving) {
            event.preventDefault()
            api.open(key)
            return true
          }
          return api.transfer.keydown(event, key) || api.roving.keydown(event, el as HTMLElement)
        },
        pointerdown: (event, { api, key }) =>
          !inMenuButton(event) && api.transfer.pointerdown(event, key),
      },
      bind: (el, part) => {
        const cleanups = [part.api.roving.bind(el, part), part.api.transfer.bindItem(el, part.key)]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
  }),
  agent: { actions: ["move", "open", "moveColumn"] },
})
