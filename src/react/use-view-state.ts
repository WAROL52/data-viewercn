"use client"

/** The view state in the URL (Q6), driven by the host's router: it gives the query string and a way to navigate. */
import { useCallback, useMemo, useState, useSyncExternalStore } from "react"
import type { ViewerChangeDetails } from "../core/viewer/viewer.ts"
import type { Fields } from "../model/fields.ts"
import { parseState, serializeState, type ViewState } from "../model/state.ts"
import { mergeParams, type UrlAdapter } from "../model/url-adapter.ts"

export interface ViewLocation {
  /** The current query string, without the `?`: your router's search params. */
  search: string
  /** Goes to a new query string on the same page: `router.push` or `router.replace`. */
  navigate: (search: string, mode: "push" | "replace") => void
}

/**
 * The view state and the function that changes it, to pass to `DataViewer` as `value` and `onValueChange`.
 *
 * The router stays the one source of truth. A change shows at once, even when the navigation finishes
 * later, and gives way to `search` as soon as the router reports a new one.
 */
export function useViewState(
  fields: Fields,
  { search, navigate }: ViewLocation,
): [ViewState, (next: ViewState, details: ViewerChangeDetails) => void] {
  const [pending, setPending] = useState<string | null>(null)
  const [seen, setSeen] = useState(search)
  if (seen !== search) {
    setSeen(search)
    setPending(null)
  }
  const query = pending ?? search
  const state = useMemo(() => parseState(new URLSearchParams(query), fields), [query, fields])
  const set = useCallback(
    (next: ViewState, details: ViewerChangeDetails) => {
      const merged = mergeParams(new URLSearchParams(query), serializeState(next)).toString()
      setPending(merged)
      // Closing an item, landing on the default view and typing a filter deserve no history entry.
      const replaces = ["item-close", "view-default", "query-input"].includes(details.reason)
      navigate(merged, replaces ? "replace" : "push")
    },
    [query, navigate],
  )
  return [state, set]
}

/** A `ViewLocation` for apps without a router, on a `UrlAdapter` (the History API, or memory in tests). */
export function useAdapterLocation(adapter: UrlAdapter, serverSearch = ""): ViewLocation {
  const search = useSyncExternalStore(
    adapter.subscribe,
    () => adapter.read().toString(),
    () => serverSearch,
  )
  const navigate = useCallback(
    (next: string, mode: "push" | "replace") => adapter.write(new URLSearchParams(next), mode),
    [adapter],
  )
  return { search, navigate }
}
