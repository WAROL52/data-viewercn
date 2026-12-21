/**
 * Management of the strip of saved views (Q24): views reordered by dragging and renamed in place. It
 * wraps ui-sdk tabs, which own selection and keys; each item here is the element around one tab.
 */
import {
  type ChangeDetails,
  createChange,
  createInlineEdit,
  createReorder,
  definePrimitive,
  type ReorderDraft,
} from "@ui-sdk/core"

/** Why the views changed order. */
export type ViewStripReason = "drag" | "move-key" | "imperative"

export type ViewStripDetails = ChangeDetails<ViewStripReason>

/**
 * The options `viewStrip` takes. A component takes them as props on its root.
 * @experimental
 */
export interface ViewStripOptions {
  /** The view ids in order. Pass them to control the strip. */
  value?: string[]
  /** The order at first, when uncontrolled. */
  defaultValue?: string[]
  /** Runs when a view wants to move. `details.cancel()` refuses it. */
  onValueChange?: (value: string[], details: ViewStripDetails) => void
  /** What each view is called, by id. */
  names?: Record<string, string>
  /** Runs when a view takes a new name. */
  onRename?: (id: string, name: string) => void
  /** Names the strip for screen readers and agents. */
  label?: string
}

type ViewStripState = {
  value: string[]
  moving: ReorderDraft | null
  editing: string | null
  names: Record<string, string>
  label: string | undefined
}

const onControl = (event: Event): boolean =>
  (event.target as Element).closest("[data-no-drag]") !== null

/**
 * The saved views of a strip.
 * @experimental
 */
export const viewStrip = definePrimitive({
  name: "view-strip",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    names: "value",
    onRename: "callback",
    label: "string",
  },
  controlled: ["value"],
  state: (options: ViewStripOptions): ViewStripState => ({
    value: options.value ?? options.defaultValue ?? [],
    moving: null,
    editing: null,
    names: options.names ?? {},
    label: options.label,
  }),
  sync: (options) => ({
    ...(options.value === undefined ? {} : { value: options.value }),
    names: options.names ?? {},
    label: options.label,
  }),
  api: (context) => {
    const change = createChange(context)
    const reorder = createReorder<ViewStripState>(context, {
      slot: "item",
      key: "value",
      draft: "moving",
      orientation: () => "horizontal",
      set: (value, details) => change("value", value, details),
      label: (id) => context.store.get().names[id],
    })
    const rename = (id: string, text: string): boolean => {
      const name = text.trim()
      if (!name) return false
      context.options().onRename?.(id, name)
      return true
    }
    const edit = createInlineEdit<ViewStripState>(context, {
      key: "editing",
      value: (id) => context.store.get().names[id] ?? id,
      // An empty name ends the edit and keeps the old one.
      commit: (id, text) => {
        rename(id, text)
        return true
      },
    })
    return {
      reorder,
      edit,
      /**
       * After a key ends a rename, gives the focus to the view's tab, next to the field. The edit
       * can't: it often starts from a menu item that is gone by then.
       */
      keepFocus: (field: HTMLElement): void => {
        const item = field.parentElement
        setTimeout(() => item?.querySelector<HTMLElement>("button")?.focus())
      },
      /** Moves a view to a place, counting from 0, as a menu or an agent does. */
      move: (id: string, index: number): boolean => reorder.move(id, index),
      /** Gives a view another name. An empty name is refused. */
      rename,
      /** Opens the name field of a view. */
      startRename: (id: string): boolean => edit.start(id),
      /** Whether a view's name field is open. */
      renaming: (id: string): boolean => context.store.get().editing === id,
    }
  },
  slots: (slot) => ({
    root: slot<object, { order: string[]; editing: string | null }>({
      role: "group",
      state: (state, { api }) => ({ order: api.reorder.order(state), editing: state.editing }),
      attrs: (state) => ({ "aria-label": state.label }),
    }),
    item: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key, api }) => ({
        "data-editing": state.editing === key ? "" : undefined,
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
      }),
      on: {
        // A control that sits on a tab, like its options menu, starts neither a drag nor a rename.
        dblclick: (event, { api, key }) => !onControl(event) && api.edit.dblclick(event, key),
        pointerdown: (event, { api, key }) =>
          !onControl(event) && !api.renaming(key) && api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    input: slot({
      on: {
        keydown: (event, { api, el }) => {
          // The arrows move the caret, not the selected tab around the field.
          event.stopPropagation()
          const ended = api.edit.inputKeydown(event)
          if (ended) api.keepFocus(el as HTMLElement)
          return ended
        },
        focusout: (event, { api }) => api.edit.end("focus-out", event),
      },
      bind: (el, { api }) => api.edit.bindInput(el as HTMLInputElement),
    }),
  }),
  agent: { actions: ["move", "rename"] },
})
