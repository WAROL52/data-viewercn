/**
 * Board interaction (Q16): cards in lists, moved between lists by pointer, keyboard or agent.
 * Built on `createTransfer`. A list is one lane and one column; the model layer names them
 * (`boardListKey`) and turns a move into an item patch (`boardPatch`).
 */
import {
  type ChangeDetails,
  createChange,
  createRovingFocus,
  createTransfer,
  definePrimitive,
  selects,
  spatialMove,
  type TransferDraft,
  type TransferLists,
  type TransferMessage,
  transferMessage,
} from "@ui-sdk/core"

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
  /** Runs when a card is pressed or Enter is pressed on it while it is not picked up. */
  onOpen?: (id: string) => void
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

type BoardState = {
  lists: TransferLists
  focused: string | null
  moving: TransferDraft | null
  labels: Record<string, string>
  listLabels: Record<string, string>
  label: string | undefined
  readOnly: boolean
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
    onOpen: "callback",
    order: "value",
    labels: "value",
    listLabels: "value",
    label: "string",
    message: "value",
    readOnly: "boolean",
  },
  controlled: ["lists"],
  state: (options: BoardOptions): BoardState => ({
    lists: options.lists ?? options.defaultLists ?? {},
    focused: null,
    moving: null,
    labels: options.labels ?? {},
    listLabels: options.listLabels ?? {},
    label: options.label,
    readOnly: options.readOnly ?? false,
  }),
  sync: (options) => ({
    ...(options.lists === undefined ? {} : { lists: options.lists }),
    labels: options.labels ?? {},
    listLabels: options.listLabels ?? {},
    label: options.label,
    readOnly: options.readOnly ?? false,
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
    return {
      roving,
      transfer,
      /** Moves a card to a list at once, for a menu or an agent. */
      move: (id: string, list: string, index = 0): boolean => transfer.move(id, list, index),
      /** Opens a card. */
      open: (id: string): void => context.options().onOpen?.(id),
    }
  },
  slots: (slot) => ({
    root: slot({ role: "group", attrs: (state) => ({ "aria-label": state.label }) }),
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
        "aria-label": state.labels[part.key],
        tabindex: part.api.roving.tabIndex(state, part),
        "data-dragging": part.api.transfer.dragging(state, part.key) ? "" : undefined,
        style: "touch-action:none;user-select:none",
      }),
      press: ({ api, key }) => api.open(key),
      on: {
        keydown: (event, { el, api, key, store }) => {
          // Enter opens, unless the card is picked up and Enter drops it. Space picks it up.
          if (event.key === "Enter" && !store.get().moving) {
            event.preventDefault()
            api.open(key)
            return true
          }
          return api.transfer.keydown(event, key) || api.roving.keydown(event, el as HTMLElement)
        },
        pointerdown: (event, { api, key }) => api.transfer.pointerdown(event, key),
      },
      bind: (el, part) => {
        const cleanups = [part.api.roving.bind(el, part), part.api.transfer.bindItem(el, part.key)]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
  }),
  agent: { actions: ["move", "open"] },
})
