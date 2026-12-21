"use client"

/**
 * A view whose items a server sends a page at a time, over TanStack Query. It gives `DataViewer`
 * its `result` and `pages`. A board asks for its numbers once and for the cards of each column
 * on their own. The app provides the `QueryClientProvider`.
 */
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useMemo, useRef } from "react"
import { defaultColumnKey } from "../model/board.ts"
import { serverResult, toRequest, type ViewRequest, type ViewResult } from "../model/engine.ts"
import type { Fields, Item } from "../model/fields.ts"
import { resolveChart, type ViewState } from "../model/state.ts"
import { type LoadPage, pagesOptions, useColumnPages } from "./use-column-pages.ts"
import type { Pages } from "./viewer.tsx"

export interface ServerViewOptions {
  fields: Fields
  state: ViewState
  /** Asks the app's route for a page: what it answers is a source's `ViewResponse`. */
  load: LoadPage
  /** How many items a page holds. */
  limit?: number
  /** The language the server writes the names of a chart in: the `locale` of the viewer. */
  locale?: string
  /** What tells this data from other data in the query cache: a project, a team. */
  queryKey?: readonly unknown[]
}

export function useServerView({
  fields,
  state,
  load,
  limit,
  locale,
  queryKey = [],
}: ServerViewOptions) {
  const client = useQueryClient()
  // What doesn't change the data, like the item that is open, is not in the request.
  const request: ViewRequest = { ...toRequest(state), ...(limit ? { limit } : {}) }
  const columnsBy =
    state.layout === "board" ? (state.columns ?? defaultColumnKey(fields)) : undefined
  // A chart is built by the server over every item: none is sent.
  const chart = state.layout === "chart" ? resolveChart(state.chart, fields) : undefined
  const overview: ViewRequest = columnsBy
    ? { ...request, columnsBy, limit: 0 }
    : chart
      ? { ...request, chart, ...(locale ? { locale } : {}), limit: 0 }
      : request
  const key = ["data-viewercn", ...queryKey]
  const view = useInfiniteQuery(pagesOptions(key, overview, load))
  const { data, hasNextPage, isFetching, error, fetchNextPage } = view
  // The cards of every column shown that holds any, each with its own pages.
  const counted = columnsBy ? data?.pages[0]?.columns : undefined
  const columns = useColumnPages(
    key,
    (counted ?? [])
      .filter((column) => !state.hidden?.includes(column.key))
      .map((column) => [
        column.key,
        {
          ...request,
          only: { field: columnsBy as string, value: column.key },
          itemsOnly: true,
        },
      ]),
    load,
  )
  const parts = columns.map((column) => column.result)
  // A column that has not started to fetch yet, or still shows the previous view, is not there.
  const loading =
    isFetching || parts.some((part) => part.isPending || part.isFetching || part.isPlaceholderData)
  // A board changes all at once: its columns answer one by one, and a card moved from one to
  // another would be in neither for a moment, taking the keyboard's focus with it.
  const held = useRef<ViewResult>(undefined)
  // The cards are read in the same render as what says there are more of them.
  const answered = parts.map((part) => part.dataUpdatedAt).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `answered` says the columns changed
  const fresh = useMemo(() => {
    const answers = data?.pages ?? []
    // An item can be sent twice when the list changes between two pages.
    const items = new Map<unknown, Item>()
    for (const answer of [...answers, ...parts.flatMap((part) => part.data?.pages ?? [])])
      for (const item of answer.items) items.set(item.id, item)
    const last = answers.at(-1) ?? { total: 0 }
    return serverResult([...items.values()], last, fields, state.group)
  }, [data, answered, fields, state.group])
  const result = columnsBy && loading && held.current ? held.current : fresh
  // Nothing is held until a first answer is whole, so the columns fill as they come.
  held.current = columnsBy && !(loading && !held.current) ? result : undefined

  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  // The key is a value, written anew on each render.
  const scope = JSON.stringify(queryKey)
  const refresh = useCallback(
    () => client.invalidateQueries({ queryKey: ["data-viewercn", ...JSON.parse(scope)] }),
    [client, scope],
  )
  const retry = useCallback(() => void refresh(), [refresh])
  const pages: Pages = {
    hasMore: hasNextPage,
    loading,
    loadMore,
    retry,
    ...(chart ? { whole: true } : {}),
    ...(columnsBy
      ? {
          columns: Object.fromEntries(
            columns.map(({ value, observer, result: part }) => [
              value,
              {
                hasMore: part.hasNextPage,
                // Its end says nothing before the cards it shows are those it has.
                loading,
                loadMore: () => void observer.fetchNextPage(),
              },
            ]),
          ),
        }
      : {}),
  }
  const failed = error ?? parts.find((part) => part.error)?.error
  if (failed) pages.error = failed
  return {
    result,
    pages,
    /** Asks the server again, after an item was changed; done when its answer is there. */
    refresh,
  }
}
