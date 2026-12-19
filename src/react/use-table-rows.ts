"use client"

/**
 * What makes a long table fast: it takes the height left in the window and renders the rows in view
 * only, with UI SDK's `createVirtualizer`.
 */

import { createVirtualizer, type VirtualItem } from "@ui-sdk/core"
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import type { TableRow } from "../model/table.ts"

/** Rows rendered before the table is measured: on the server, and on the first pass. */
const FIRST = 50
/** Heights a row starts from, in pixels, until it is measured. The header is one item row. */
const ITEM = 37
const GROUP = 41
/** The space kept under the table, and the least height it takes. */
const BELOW = 16
const LEAST = 256
const NONE: VirtualItem[] = []

export function useTableRows(rows: TableRow[]) {
  const latest = useRef(rows)
  latest.current = rows
  const active = useRef(-1)
  const groups = useRef<number[]>([])
  groups.current = rows.flatMap((row, index) => (row.kind === "group" ? [index] : []))
  const [virtual] = useState(() =>
    createVirtualizer({
      count: () => latest.current.length,
      key: (index) => {
        const row = latest.current[index] as TableRow
        return row.kind === "group" ? `g-${row.key}` : row.id
      },
      estimate: (index) => (latest.current[index]?.kind === "group" ? GROUP : ITEM),
      overscan: 8,
      scrollMargin: ITEM,
      // Group headers stay, to stick under the column names while their rows scroll; so does the
      // row the keyboard is on, so scrolling away from it does not drop focus.
      keep: () => [active.current, ...groups.current],
    }),
  )
  const items = useSyncExternalStore(virtual.subscribe, virtual.items, () => NONE)
  const [sized, setSized] = useState(false)
  const [height, setHeight] = useState<number>()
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
      const resize = () => {
        const top = el.getBoundingClientRect().top + window.scrollY
        setHeight(Math.max(LEAST, window.innerHeight - top - BELOW))
      }
      resize()
      // What is above the table may grow or shrink, which moves it.
      const above = new ResizeObserver(resize)
      above.observe(document.body)
      window.addEventListener("resize", resize)
      const disconnect = virtual.connect(el)
      setSized(el.clientHeight > 0)
      const scroll = () => {
        scrolled.current = el.scrollTop
        follow()
      }
      el.addEventListener("scroll", scroll, { passive: true })
      return () => {
        el.removeEventListener("scroll", scroll)
        above.disconnect()
        window.removeEventListener("resize", resize)
        disconnect()
      }
    },
    [virtual, follow],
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
    for (let index = 0; index < Math.min(rows.length, FIRST); index++) shown.push({ index, gap: 0 })
  }

  return {
    scroller,
    current,
    height,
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
