"use client"

/**
 * A view whose items a server sends a page at a time, over TanStack Query. It gives `DataViewer`
 * its `result` and `pages`. The app provides the `QueryClientProvider`.
 */
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"
import { useCallback, useMemo } from "react"
import { serverResult, toRequest, type ViewRequest, type ViewResponse } from "../model/engine.ts"
import type { Fields, Item } from "../model/fields.ts"
import type { ViewState } from "../model/state.ts"
import type { Pages } from "./viewer.tsx"

export interface ServerViewOptions {
  fields: Fields
  state: ViewState
  /** Asks the app's route for a page: what it answers is a source's `ViewResponse`. */
  load: (request: ViewRequest, options: { signal: AbortSignal }) => Promise<ViewResponse>
  /** How many items a page holds. */
  limit?: number
  /** What tells this data from other data in the query cache: a project, a team. */
  queryKey?: readonly unknown[]
}

export function useServerView({ fields, state, load, limit, queryKey = [] }: ServerViewOptions) {
  // What doesn't change the data, like the item that is open, is not in the request.
  const request: ViewRequest = { ...toRequest(state), ...(limit ? { limit } : {}) }
  const query = useInfiniteQuery({
    queryKey: ["data-viewercn", ...queryKey, request],
    queryFn: ({ pageParam, signal }) =>
      load({ ...request, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: "",
    getNextPageParam: (page) => page.next,
    // The view on screen stays while the next one is on its way.
    placeholderData: keepPreviousData,
  })
  const { data, hasNextPage, isFetching, error, fetchNextPage, refetch } = query
  const result = useMemo(() => {
    const answers = data?.pages ?? []
    // An item can be sent twice when the list changes between two pages.
    const items = new Map<unknown, Item>()
    for (const page of answers) for (const item of page.items) items.set(item.id, item)
    const last = answers.at(-1) ?? { total: 0 }
    return serverResult([...items.values()], last, fields, state.group)
  }, [data, fields, state.group])
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const refresh = useCallback(async () => void (await refetch()), [refetch])
  const retry = useCallback(() => void refresh(), [refresh])
  const pages = useMemo<Pages>(
    () => ({
      hasMore: hasNextPage,
      loading: isFetching,
      loadMore,
      retry,
      ...(error ? { error } : {}),
    }),
    [hasNextPage, isFetching, loadMore, retry, error],
  )
  return {
    result,
    pages,
    /** Asks the server again, after an item was changed; done when its answer is there. */
    refresh,
  }
}
