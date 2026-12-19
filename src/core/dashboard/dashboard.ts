/**
 * Dashboard editing (Q23): sections in rows, moved between rows or inside one by pointer, keyboard or
 * agent, only while the dashboard is being edited. Built on `createTransfer`; the model layer turns the
 * lists back into a dashboard definition (`applyDashboardLists`).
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

/** Why the sections changed place. */
export type DashboardChangeReason = "drag" | "move-key" | "imperative"

export type DashboardChangeDetails = ChangeDetails<DashboardChangeReason> & {
  /** The section that moved. */
  key: string
  from: string
  to: string
  index: number
}

/**
 * The options `dashboard` takes. A component takes them as props on its root.
 * @experimental
 */
export interface DashboardOptions {
  /** The section ids of every row. Pass them to control the dashboard. */
  lists?: TransferLists
  /** The lists at first, when uncontrolled. */
  defaultLists?: TransferLists
  /** Runs when a section wants to move. `details.cancel()` refuses it. */
  onListsChange?: (lists: TransferLists, details: DashboardChangeDetails) => void
  /** The rows in the order the arrow keys go through them. */
  order?: string[]
  /** What each section is called, by id. */
  labels?: Record<string, string>
  /** What each row is called, by id. */
  rowLabels?: Record<string, string>
  /** Names the dashboard for screen readers. */
  label?: string
  /** The sentences screen readers hear for each step. Defaults to English. */
  message?: (message: TransferMessage) => string
  /** Whether sections can be moved. They can't unless the dashboard is being edited. */
  editing?: boolean
}

type DashboardState = {
  lists: TransferLists
  focused: string | null
  moving: TransferDraft | null
  labels: Record<string, string>
  rowLabels: Record<string, string>
  label: string | undefined
  editing: boolean
}

/**
 * A dashboard: rows hold sections. While editing, Space picks a section up, the arrows carry it, Space
 * drops it and Escape puts it back.
 * @experimental
 */
export const dashboard = definePrimitive({
  name: "dashboard",
  options: {
    lists: "value",
    defaultLists: "value",
    onListsChange: "callback",
    order: "value",
    labels: "value",
    rowLabels: "value",
    label: "string",
    message: "value",
    editing: "boolean",
  },
  controlled: ["lists"],
  state: (options: DashboardOptions): DashboardState => ({
    lists: options.lists ?? options.defaultLists ?? {},
    focused: null,
    moving: null,
    labels: options.labels ?? {},
    rowLabels: options.rowLabels ?? {},
    label: options.label,
    editing: options.editing ?? false,
  }),
  sync: (options) => ({
    ...(options.lists === undefined ? {} : { lists: options.lists }),
    labels: options.labels ?? {},
    rowLabels: options.rowLabels ?? {},
    label: options.label,
    editing: options.editing ?? false,
  }),
  api: (context) => {
    const change = createChange(context)
    const roving = createRovingFocus<DashboardState, { value: string }>(context, {
      slot: "section",
      key: "focused",
      move: spatialMove(),
    })
    const transfer = createTransfer<DashboardState>(context, {
      key: "lists",
      draft: "moving",
      set: (value, details) => change("lists", value, details),
      order: () => context.options().order ?? Object.keys(context.store.get().lists),
      disabled: () => !context.store.get().editing,
      label: (key) => context.store.get().labels[key],
      listLabel: (list) => context.store.get().rowLabels[list],
      message: (m) => (context.options().message ?? transferMessage)(m),
      createAutoScroll: false,
    })
    return {
      roving,
      transfer,
      /** Moves a section to a row at once, for a menu or an agent. */
      move: (id: string, row: string, index = 0): boolean => transfer.move(id, row, index),
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "aria-label": state.label,
        "data-editing": state.editing ? "" : undefined,
      }),
    }),
    row: slot<{ value: string }>({
      role: "listbox",
      keys: { none: "The sections handle them." },
      props: { value: "string" },
      attrs: (state, { key }) => ({ "aria-label": state.rowLabels[key] ?? key }),
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    section: slot<{ value: string }>({
      role: "option",
      focus: "roving",
      press: { none: "A section only moves while editing; what it shows has its own controls." },
      props: { value: "string" },
      selects: selects({ focused: ({ key }) => [key, null] }),
      attrs: (state, part) => ({
        "aria-selected": String(part.api.transfer.moving(state, part.key)),
        "aria-label": state.labels[part.key],
        tabindex: part.api.roving.tabIndex(state, part),
        "data-dragging": part.api.transfer.dragging(state, part.key) ? "" : undefined,
        style: state.editing ? "touch-action:none;user-select:none" : undefined,
      }),
      on: {
        keydown: (event, { el, api, key }) => {
          // A key pressed on a control inside the section belongs to that control.
          if (event.target !== el) return false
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
  agent: { actions: ["move"] },
})
