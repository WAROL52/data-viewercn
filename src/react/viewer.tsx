"use client"

/** The data viewer root: the view state, the visible items, translations and the item commit, for every layout below it. */
import { OverlayHost } from "@ui-sdk/react/overlays"
import type { PartProps } from "@ui-sdk/react/primitive"
import { usePart, usePrimitive } from "@ui-sdk/react/primitive"
import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react"
import { type ViewerChangeDetails, viewer } from "../core/viewer/viewer.ts"
import { runView, type ViewResult } from "../model/engine.ts"
import type { Fields, Item } from "../model/fields.ts"
import { createTranslator, type MessageKey, type Messages, type Translator } from "../model/i18n.ts"
import type { ViewState } from "../model/state.ts"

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
  /** Saves a change to one item. Returns an error message when it was refused. */
  commit: (item: Item, patch: Record<string, unknown>) => Promise<string | undefined>
  /** Whether items can be changed: `onItemChange` was given. */
  editable: boolean
}

const Context = createContext<ViewerContextValue | null>(null)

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
  children?: ReactNode
}

export function DataViewer({
  fields,
  items = [],
  result,
  value,
  onValueChange,
  onItemChange,
  locale = "en",
  messages,
  t,
  today,
  children,
  ...props
}: DataViewerProps): ReactNode {
  const handle = usePrimitive(viewer, { value, onValueChange, label: props["aria-label"] })
  const translate = useMemo(
    () => t ?? createTranslator({ locale, ...(messages ? { messages } : {}) }),
    [t, locale, messages],
  )
  const visible = useMemo(
    () => result ?? runView(items, fields, value, today ? { today } : undefined),
    [result, items, fields, value, today],
  )
  const commit = useCallback(
    async (item: Item, patch: Record<string, unknown>): Promise<string | undefined> => {
      const outcome = await onItemChange?.(item, patch)
      return typeof outcome === "string" ? outcome : undefined
    },
    [onItemChange],
  )
  const context = useMemo<ViewerContextValue>(
    () => ({
      fields,
      state: value,
      result: visible,
      t: translate,
      locale,
      api: handle.api,
      today: today ?? new Date().toISOString().slice(0, 10),
      commit,
      editable: onItemChange !== undefined,
    }),
    [fields, value, visible, translate, locale, handle.api, today, commit, onItemChange],
  )
  const root = usePart(handle, "root", {}, { ...props, children }, "section")
  return (
    <Context.Provider value={context}>
      {root}
      <OverlayHost />
    </Context.Provider>
  )
}

export type { MessageKey }
