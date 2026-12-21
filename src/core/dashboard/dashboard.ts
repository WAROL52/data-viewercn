/**
 * Dashboard editing (Q23): a page of sections, each cut into places that hold blocks, only while the
 * dashboard is being edited. A section is moved up or down by its handle (`createReorder`); a block is
 * carried from a place to another, by pointer, keyboard or agent (`createTransfer`). The model layer
 * says what a move does to the page: a block that lands on another changes places with it.
 */
import {
  type ChangeDetails,
  createChange,
  createReorder,
  createTransfer,
  definePrimitive,
  type ReorderDraft,
  type ReorderMessage,
  reorderMessage,
  type TransferDraft,
  type TransferLists,
  type TransferMessage,
  transferMessage,
} from "@ui-sdk/core"

/** Why something changed place. */
export type DashboardChangeReason = "drag" | "move-key" | "imperative"

export type DashboardChangeDetails = ChangeDetails<DashboardChangeReason> & {
  /** The block that moved. */
  key: string
  /** The places it left and reached. */
  from: string
  to: string
  index: number
}

/**
 * The options `dashboard` takes. A component takes them as props on its root.
 * @experimental
 */
export interface DashboardOptions {
  /** The block in every place, by place. Pass them to control the dashboard. */
  lists?: TransferLists
  /** The places at first, when uncontrolled. */
  defaultLists?: TransferLists
  /** Runs when a block wants to move. `details.cancel()` refuses it. */
  onListsChange?: (lists: TransferLists, details: DashboardChangeDetails) => void
  /** The section ids from the top down. Pass them to control the dashboard. */
  sections?: string[]
  /** The sections at first, when uncontrolled. */
  defaultSections?: string[]
  /** Runs when a section wants to move. `details.cancel()` refuses it. */
  onSectionsChange?: (sections: string[], details: ChangeDetails<DashboardChangeReason>) => void
  /** What each block is called, by id. */
  labels?: Record<string, string>
  /** What each place is called, by place. */
  placeLabels?: Record<string, string>
  /** What each section is called, by id. */
  sectionLabels?: Record<string, string>
  /** Names the dashboard for screen readers. */
  label?: string
  /** The sentences screen readers hear for each step of a block's move. Defaults to English. */
  message?: (message: TransferMessage) => string
  /** The same for a section's move. */
  sectionMessage?: (message: ReorderMessage) => string
  /** Whether anything can be moved. Nothing can unless the dashboard is being edited. */
  editing?: boolean
}

type DashboardState = {
  lists: TransferLists
  sections: string[]
  moving: TransferDraft | null
  sorting: ReorderDraft | null
  labels: Record<string, string>
  placeLabels: Record<string, string>
  sectionLabels: Record<string, string>
  label: string | undefined
  editing: boolean
}

/**
 * A dashboard: sections of places that hold blocks. While editing, Space picks up a block or a
 * section's handle, the arrows carry it, Space drops it and Escape puts it back.
 * @experimental
 */
export const dashboard = definePrimitive({
  name: "dashboard",
  options: {
    lists: "value",
    defaultLists: "value",
    onListsChange: "callback",
    sections: "value",
    defaultSections: "value",
    onSectionsChange: "callback",
    labels: "value",
    placeLabels: "value",
    sectionLabels: "value",
    label: "string",
    message: "value",
    sectionMessage: "value",
    editing: "boolean",
  },
  controlled: ["lists", "sections"],
  state: (options: DashboardOptions): DashboardState => ({
    lists: options.lists ?? options.defaultLists ?? {},
    sections: options.sections ?? options.defaultSections ?? [],
    moving: null,
    sorting: null,
    labels: options.labels ?? {},
    placeLabels: options.placeLabels ?? {},
    sectionLabels: options.sectionLabels ?? {},
    label: options.label,
    editing: options.editing ?? false,
  }),
  sync: (options) => ({
    ...(options.lists === undefined ? {} : { lists: options.lists }),
    ...(options.sections === undefined ? {} : { sections: options.sections }),
    labels: options.labels ?? {},
    placeLabels: options.placeLabels ?? {},
    sectionLabels: options.sectionLabels ?? {},
    label: options.label,
    editing: options.editing ?? false,
  }),
  api: (context) => {
    const change = createChange(context)
    const disabled = (): boolean => !context.store.get().editing
    const transfer = createTransfer<DashboardState>(context, {
      key: "lists",
      draft: "moving",
      set: (value, details) => change("lists", value, details),
      disabled,
      label: (key) => context.store.get().labels[key],
      listLabel: (list) => context.store.get().placeLabels[list],
      message: (m) => (context.options().message ?? transferMessage)(m),
      createAutoScroll: false,
    })
    const reorder = createReorder(context, {
      slot: "section",
      key: "sections",
      draft: "sorting",
      set: (value, details) => change("sections", value, details),
      disabled,
      label: (key) => context.store.get().sectionLabels[key],
      message: (m) => (context.options().sectionMessage ?? reorderMessage)(m),
    })
    return {
      transfer,
      reorder,
      /** Moves a block to a place at once, for a menu or an agent. */
      move: (id: string, place: string): boolean => transfer.move(id, place, 0),
      /** Moves a section to a rank at once, for a menu or an agent. */
      moveSection: (id: string, index: number): boolean => reorder.move(id, index),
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
    section: slot<{ value: string }>({
      role: "group",
      props: { value: "string" },
      attrs: (state, part) => ({
        "aria-label": state.sectionLabels[part.key],
        "data-dragging": part.api.reorder.dragging(state, part.key) ? "" : undefined,
        // The rank while one is carried: what is between the sections takes the even ones.
        style: `order:${part.api.reorder.order(state).indexOf(part.key) * 2 + 1}`,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      role: "button",
      focus: "native",
      props: { value: "string" },
      press: { none: "It is picked up with Space or a drag, not pressed." },
      attrs: (state, part) => ({
        type: "button",
        "aria-label": state.sectionLabels[part.key],
        "aria-pressed": String(part.api.reorder.moving(state, part.key)),
        style: "touch-action:none",
      }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
    }),
    place: slot<{ value: string }>({
      role: "group",
      props: { value: "string" },
      attrs: (state, part) => {
        const { moving } = state
        const landing = moving && part.api.transfer.lists(state)[part.key]?.includes(moving.key)
        return {
          "aria-label": state.placeLabels[part.key],
          // Where the block being carried would land.
          "data-target": landing ? "" : undefined,
        }
      },
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    block: slot<{ value: string }>({
      role: "group",
      props: { value: "string" },
      attrs: (state, part) => ({
        "aria-label": state.labels[part.key],
        "data-moving": part.api.transfer.moving(state, part.key) ? "" : undefined,
        "data-dragging": part.api.transfer.dragging(state, part.key) ? "" : undefined,
      }),
      bind: (el, part) => part.api.transfer.bindItem(el, part.key),
    }),
    // What a block is carried by: what it holds keeps its own drags and keys.
    grip: slot<{ value: string }>({
      role: "button",
      focus: "native",
      props: { value: "string" },
      press: { none: "It is picked up with Space or a drag, not pressed." },
      attrs: (state, part) => ({
        type: "button",
        "aria-label": state.labels[part.key],
        "aria-pressed": String(part.api.transfer.moving(state, part.key)),
        style: "touch-action:none",
      }),
      on: {
        keydown: (event, { api, key }) => api.transfer.keydown(event, key),
        pointerdown: (event, { api, key }) => api.transfer.pointerdown(event, key),
      },
    }),
  }),
  agent: { actions: ["move", "moveSection"] },
})
