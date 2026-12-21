"use client"

/**
 * What makes a long table or roadmap fast: it takes the height left in the window and renders the
 * rows in view only, with UI SDK's `createVirtualizer`.
 */

import { createVirtualizer, type VirtualItem } from "@ui-sdk/core"
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { useFillHeight } from "./use-fill-height.ts"

/** A row or the name of a group, in the order they show. */
export type VirtualRow = { kind: "group"; key: string } | { kind: "item"; id: string }

export interface VirtualRowsOptions {
  /** Rows rendered before the box is measured: on the server, and on the first pass. */
  first: number
  /** Heights an item and a group name start from, in pixels, until they are measured. */
  item: number
  group: number
  /** The height of what stays above the rows. */
  head: number
  /** Ids to keep rendered besides the row the keyboard is on, like one being gone to. */
  wanted?: () => (string | undefined)[]
}

const NONE: VirtualItem[] = []

export function useVirtualRows(rows: VirtualRow[], options: VirtualRowsOptions) {
  const settings = useRef(options)
  settings.current = options
  const latest = useRef(rows)
  latest.current = rows
  const active = useRef(-1)
  const groups = useRef<number[]>([])
  groups.current = rows.flatMap((row, index) => (row.kind === "group" ? [index] : []))
  const [virtual] = useState(() =>
    createVirtualizer({
      count: () => latest.current.length,
      key: (index) => {
        const row = latest.current[index] as VirtualRow
        return row.kind === "group" ? `g-${row.key}` : row.id
      },
      estimate: (index) =>
        settings.current[latest.current[index]?.kind === "group" ? "group" : "item"],
      overscan: 8,
      scrollMargin: options.head,
      // Group headers stay, to stick under the column names while their rows scroll; so does the
      // row the keyboard is on, so scrolling away from it does not drop focus.
      keep: () => {
        const wanted = settings.current.wanted?.() ?? []
        const found = latest.current.flatMap((row, index) =>
          row.kind === "item" && wanted.includes(row.id) ? [index] : [],
        )
        return [active.current, ...found, ...groups.current]
      },
    }),
  )
  const items = useSyncExternalStore(virtual.subscribe, virtual.items, () => NONE)
  const [sized, setSized] = useState(false)
  const fill = useFillHeight()
  // The group whose rows are under the header row: the ones before it are left behind.
  const [current, setCurrent] = useState(-1)
  const scrolled = useRef(0)
  const follow = useCallback(() => {
    let found = -1
    for (const item of virtual.items())
      if (item.start <= scrolled.current && groups.current.includes(item.index)) found = item.index
    setCurrent(found)
  }, [virtual])

  // Rows that change without a scroll are read again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new rows are what calls for it
  useLayoutEffect(() => {
    virtual.refresh()
    follow()
  }, [rows, virtual, follow])

  const scroller = useCallback(
    (node: HTMLElement | null) => {
      // React calls a ref that returns its cleanup with an element only.
      const el = node as HTMLElement
      const unfill = fill(el)
      const disconnect = virtual.connect(el)
      setSized(el.clientHeight > 0)
      const scroll = () => {
        scrolled.current = el.scrollTop
        follow()
      }
      el.addEventListener("scroll", scroll, { passive: true })
      return () => {
        el.removeEventListener("scroll", scroll)
        unfill()
        disconnect()
      }
    },
    [virtual, follow, fill],
  )

  // The rows to render, with the space the others would take before each.
  const shown: { index: number; gap: number }[] = []
  let end = 0
  if (sized) {
    for (const item of items) {
      shown.push({ index: item.index, gap: item.start - end })
      end = item.start + item.size
    }
  } else {
    for (let index = 0; index < Math.min(rows.length, options.first); index++)
      shown.push({ index, gap: 0 })
  }

  return {
    /** Reads the rows again, when what has to be kept changed. */
    refresh: virtual.refresh,
    scroller,
    current,
    shown,
    /** The space the rows after the last rendered one would take. */
    rest: sized ? Math.max(0, virtual.size() - end) : 0,
    /** Measures a row once it is rendered, and whenever it resizes. */
    measure: (index: number) => (el: HTMLElement | null) => virtual.measure(index, el),
    /**
     * Brings a row the keyboard goes to into view, when it isn't rendered, or is a group left behind:
     * that one is under the header of the current group, where focusing it would not scroll.
     */
    reveal: (index: number) => {
      const left = index < current && groups.current.includes(index)
      if (left || !virtual.items().some((item) => item.index === index))
        virtual.scrollToIndex(index)
    },
    setActive: (index: number) => {
      active.current = index
    },
  }
}
