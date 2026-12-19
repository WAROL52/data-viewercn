"use client"

/** The view state in the URL (Q6): read with `useSyncExternalStore`, written through a `UrlAdapter`. */
import { useCallback, useMemo, useSyncExternalStore } from "react"
import type { ViewerChangeDetails } from "../core/viewer/viewer.ts"
import type { Fields } from "../model/fields.ts"
import { parseState, serializeState, type ViewState } from "../model/state.ts"
import {
  createHistoryAdapter,
  createMemoryUrlAdapter,
  type UrlAdapter,
} from "../model/url-adapter.ts"

export interface UseViewStateOptions {
  /** Where the state lives. Defaults to the browser's History API, or memory on the server. */
  adapter?: UrlAdapter
  /** The query string to render with on the server, like Next's `searchParams`. */
  search?: string
}

/** The view state and the function that changes it, to pass to `DataViewer` as `value` and `onValueChange`. */
export function useViewState(
  fields: Fields,
  options: UseViewStateOptions = {},
): [ViewState, (next: ViewState, details: ViewerChangeDetails) => void] {
  const { adapter: given, search = "" } = options
  const adapter = useMemo(
    () =>
      given ??
      (typeof window === "undefined"
        ? createMemoryUrlAdapter(search)
        : createHistoryAdapter(window)),
    [given, search],
  )
  const snapshot = useSyncExternalStore(
    adapter.subscribe,
    () => adapter.read().toString(),
    () => search,
  )
  const state = useMemo(() => parseState(new URLSearchParams(snapshot), fields), [snapshot, fields])
  const set = useCallback(
    (next: ViewState, details: ViewerChangeDetails) =>
      adapter.write(serializeState(next), details.reason === "item-close" ? "replace" : "push"),
    [adapter],
  )
  return [state, set]
}
