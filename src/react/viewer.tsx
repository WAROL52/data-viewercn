"use client"

import type { PartProps } from "@ui-sdk/react/primitive"
import { usePart, usePrimitive } from "@ui-sdk/react/primitive"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react"
import { type ViewerChangeDetails, viewer } from "../core/viewer/viewer"
/** The data viewer root: the view state, the visible items, translations and the item commit, for every layout below it. */
import { type Calendar, closedDate } from "../model/calendar"
import { runView, uniqueItems, type ViewResult } from "../model/engine"
import type { Fields, Item } from "../model/fields"
import {
  createTranslator,
  formatDate,
  type MessageKey,
  type Messages,
  type Translator,
} from "../model/i18n"
import type { ViewState } from "../model/state"

type ViewerApi = ReturnType<typeof usePrimitive<typeof viewer>>["api"]

export interface ViewerContextValue {
  fields: Fields
  state: ViewState
  result: ViewResult
  t: Translator
  locale: string
  api: ViewerApi
  /** The day the roadmap and relative dates count from, `YYYY-MM-DD`. */
  today: string
  /** The holidays, special and disabled days. */
  calendar?: Calendar | undefined
  /** Takes a changed calendar: `onCalendarChange` was given. */
  changeCalendar?: ((next: Calendar) => void) | undefined
  /** Why a change can't be made, like a date on a disabled day. */
  refuse: (item: Item, patch: Record<string, unknown>) => string | undefined
  /** Saves a change to one item. Returns an error message when it was refused. */
  commit: (item: Item, patch: Record<string, unknown>) => Promise<string | undefined>
  /** Saves a change from a gesture with no field to say why it failed: a refusal is shown above the view. */
  save: (item: Item, patch: Record<string, unknown>) => Promise<void>
  /** Why the last change was refused, until the next one is saved or this is dismissed. */
  refusal: string | undefined
  dismissRefusal: () => void
  /** Whether items can be changed: `onItemChange` was given. */
  editable: boolean
  /** Every item, unfiltered: what the filter field suggests values from. */
  items: Item[]
  /** Who `@me` is in a filter. */
  me?: string | undefined
  /** Set when the items come from a server, a page at a time. */
  pages?: Pages | undefined
  /** The open saved view, which `ViewTabs` publishes for the filter line and the View menu. */
  openView: OpenView | undefined
  setOpenView: (view: OpenView | undefined) => void
}

/** What a source that sends its items a page at a time says of them. */
export interface Pages {
  hasMore: boolean
  /** A page, or the first of a new view, is on its way. */
  loading: boolean
  loadMore: () => void
  /** Why the last request failed. */
  error?: Error | undefined
  retry: () => void
  /** The view is made of numbers alone: there are no items to load. */
  whole?: boolean
  /** Reads a view held within this one, on its own: a block of a dashboard. */
  held?: (
    view: { state: ViewState; within: ViewState; numbers: boolean },
    render: (view: { result: ViewResult; pages: Pages }) => ReactNode,
  ) => ReactNode
  /** For a board, whose columns are read on their own: the pages of each, by value. */
  columns?: Record<string, ColumnPages> | undefined
}

export interface ColumnPages {
  hasMore: boolean
  loading: boolean
  loadMore: () => void
}

export type OpenViewAction = "rename" | "duplicate" | "save" | "save-as" | "discard" | "delete"

export interface OpenView {
  /** Whether it has changes that are not saved. */
  unsaved: boolean
  run: (action: OpenViewAction) => void
}

const Context = createContext<ViewerContextValue | null>(null)

/** Apart from the viewer: apps write it inline, and only the menus of the items read it. */
const ItemActions = createContext<((item: Item) => ReactNode) | undefined>(undefined)

/** What the app adds to the menu of an item. */
export function useItemActions(): ((item: Item) => ReactNode) | undefined {
  return useContext(ItemActions)
}

/** Without `items`: the same array at every render, so that nothing is computed again. */
const NO_ITEMS: Item[] = []

/** The viewer a layout belongs to. Throws outside a `DataViewer`. */
// biome-ignore lint/suspicious/noConfusingVoidType: `void` lets `() => {}` be passed as a handler that accepts the change
type ItemChangeResult = string | void

export function useViewer(): ViewerContextValue {
  const value = useContext(Context)
  if (!value) throw new Error("useViewer must be used inside a DataViewer")
  return value
}

export interface DataViewerProps extends Omit<PartProps<"section">, "children" | "defaultValue"> {
  fields: Fields
  /** Every item. The viewer filters, sorts and groups them. */
  items?: Item[]
  /** The result computed on the server, instead of `items`. */
  result?: ViewResult
  /** The view. Keep it in the URL with `useViewState`. */
  value: ViewState
  onValueChange: (value: ViewState, details: ViewerChangeDetails) => void
  /** With a `result` that holds some of the items: how to get the others. */
  pages?: Pages
  /** Without `onItemChange` nothing is editable. */
  /** Saves a change to an item. Return a message to refuse it, or a promise of one. */
  onItemChange?: (
    item: Item,
    patch: Record<string, unknown>,
  ) => ItemChangeResult | Promise<ItemChangeResult>
  locale?: string
  messages?: Partial<Messages>
  t?: Translator
  /** The date the roadmap and relative dates count from, `YYYY-MM-DD`. */
  today?: string
  /**
   * Holidays, special days and disabled days, which the roadmap shows; no bar starts or ends on a
   * disabled one.
   */
  calendar?: Calendar
  /** Lets the calendar be edited from the roadmap: keep what it is given. */
  onCalendarChange?: (next: Calendar) => void
  /** Who `@me` is in a filter. */
  me?: string
  /**
   * What can be done with an item, as `DropdownMenuItem`s for its menu (the last column of the
   * table). The menu always offers to open the item.
   */
  itemActions?: (item: Item) => ReactNode
  children?: ReactNode
}

export function DataViewer({
  fields,
  items: given = NO_ITEMS,
  result,
  pages,
  value,
  onValueChange,
  onItemChange,
  locale = "en",
  messages,
  t,
  today,
  calendar,
  onCalendarChange,
  me,
  itemActions,
  children,
  ...props
}: DataViewerProps): ReactNode {
  // What the layouts and the editor look up by id (`uniqueItems`).
  const items = useMemo(() => uniqueItems(given), [given])
  const handle = usePrimitive(viewer, { value, onValueChange, label: props["aria-label"] })
  const [openView, setOpenView] = useState<OpenView>()
  const translate = useMemo(
    () => t ?? createTranslator({ locale, ...(messages ? { messages } : {}) }),
    [t, locale, messages],
  )
  const visible = useMemo(
    () =>
      result ??
      runView(items, fields, value, { ...(today ? { today } : {}), ...(me ? { me } : {}) }),
    [result, items, fields, value, today, me],
  )
  // Apps write their callbacks inline. Read when called, they leave the layouts as they are.
  const callbacks = useRef({ onItemChange, onCalendarChange })
  callbacks.current = { onItemChange, onCalendarChange }
  const takesCalendar = onCalendarChange !== undefined
  const changeCalendar = useMemo(
    () =>
      takesCalendar ? (next: Calendar) => callbacks.current.onCalendarChange?.(next) : undefined,
    [takesCalendar],
  )
  const editable = onItemChange !== undefined
  const refuse = useCallback(
    (item: Item, patch: Record<string, unknown>): string | undefined => {
      const date = closedDate(calendar ?? [], fields, item, patch)
      return date && translate("calendar.unavailable", { date: formatDate(date, locale) })
    },
    [calendar, fields, translate, locale],
  )
  const commit = useCallback(
    async (item: Item, patch: Record<string, unknown>): Promise<string | undefined> => {
      const refused = refuse(item, patch)
      if (refused) return refused
      try {
        const outcome = await callbacks.current.onItemChange?.(item, patch)
        return typeof outcome === "string" ? outcome : undefined
      } catch {
        // A callback that throws saved nothing: the user is told, not left with a cell that lies.
        return translate("edit.failed")
      }
    },
    [refuse, translate],
  )
  const [refusal, setRefusal] = useState<string>()
  const save = useCallback(
    async (item: Item, patch: Record<string, unknown>): Promise<void> => {
      setRefusal(await commit(item, patch))
    },
    [commit],
  )
  const dismissRefusal = useCallback(() => setRefusal(undefined), [])
  const context = useMemo<ViewerContextValue>(
    () => ({
      fields,
      state: value,
      result: visible,
      t: translate,
      locale,
      api: handle.api,
      today: today ?? new Date().toISOString().slice(0, 10),
      calendar,
      changeCalendar,
      refuse,
      commit,
      save,
      refusal,
      dismissRefusal,
      editable,
      items,
      me,
      openView,
      setOpenView,
      pages,
    }),
    [
      fields,
      value,
      visible,
      translate,
      locale,
      handle.api,
      today,
      calendar,
      changeCalendar,
      refuse,
      commit,
      save,
      refusal,
      dismissRefusal,
      editable,
      items,
      me,
      openView,
      pages,
    ],
  )
  const root = usePart(handle, "root", {}, { ...props, children }, "section")
  return (
    <Context.Provider value={context}>
      <ItemActions.Provider value={itemActions}>{root}</ItemActions.Provider>
    </Context.Provider>
  )
}

export type { MessageKey }
