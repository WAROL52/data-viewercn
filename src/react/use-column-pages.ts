"use client"

/**
 * One list of pages for each column of a board, over TanStack Query's own observers: their number
 * follows the data, which hooks can't.
 */
import {
  type InfiniteData,
  InfiniteQueryObserver,
  keepPreviousData,
  type QueryKey,
  useQueryClient,
} from "@tanstack/react-query"
import { useEffect, useReducer, useRef } from "react"
import type { ViewRequest, ViewResponse } from "../model/engine.ts"

export type LoadPage = (
  request: ViewRequest,
  options: { signal: AbortSignal },
) => Promise<ViewResponse>

/** The pages of one request, the next one asked for with what the last one says. */
export function pagesOptions(queryKey: QueryKey, request: ViewRequest, load: LoadPage) {
  return {
    queryKey: [...queryKey, request],
    queryFn: ({ pageParam, signal }: { pageParam: string; signal: AbortSignal }) =>
      load({ ...request, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: "",
    getNextPageParam: (page: ViewResponse) => page.next,
    // The view on screen stays while the next one is on its way.
    placeholderData: keepPreviousData,
  }
}

type Observer = InfiniteQueryObserver<
  ViewResponse,
  Error,
  InfiniteData<ViewResponse>,
  QueryKey,
  string
>

type Options = Parameters<Observer["getOptimisticResult"]>[0]

export function useColumnPages(
  queryKey: QueryKey,
  requests: [string, ViewRequest][],
  load: LoadPage,
) {
  const client = useQueryClient()
  const kept = useRef(new Map<string, Observer>())
  const [, changed] = useReducer((n: number) => n + 1, 0)
  const columns = requests.map(([value, request]) => {
    // Typed for a plain query: an infinite one takes its defaults the same way.
    const options = client.defaultQueryOptions(
      pagesOptions(queryKey, request, load) as never,
    ) as unknown as Options
    let observer = kept.current.get(value)
    if (!observer) {
      observer = new InfiniteQueryObserver(client, options)
      kept.current.set(value, observer)
    }
    return { value, options, observer, result: observer.getOptimisticResult(options) }
  })
  const latest = useRef(columns)
  latest.current = columns
  const asked = JSON.stringify([queryKey, requests])
  // biome-ignore lint/correctness/useExhaustiveDependencies: the requests are what calls for it
  useEffect(() => {
    const offs = latest.current.map(({ observer, options }) => {
      observer.setOptions(options)
      return observer.subscribe(changed)
    })
    // What arrived before the subscription.
    changed()
    return () => {
      for (const off of offs) off()
    }
  }, [asked])
  return columns
}
