"use client"

/** The timeline's horizontal place: what is in view, and going to today, earlier or later. */

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

/** What is in view is kept to this many pixels, so scrolling renders only now and then. */
const STEP = 40

/** The part of the timeline that shows, in pixels from its start. */
export type View = { from: number; to: number }

/** Before the timeline is measured, all of it may show. */
const ALL: View = { from: 0, to: Number.POSITIVE_INFINITY }

/** The view outside React's state: scrolling renders only what reads it, not the whole roadmap. */
function createViewStore() {
  const listeners = new Set<() => void>()
  let view = ALL
  return {
    get: () => view,
    set(next: View) {
      if (view.from === next.from && view.to === next.to) return
      view = next
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

/** What a part of the roadmap reads from the view; it renders when that answer changes. */
export function useView<T>(
  timeline: Pick<ReturnType<typeof createViewStore>, "get" | "subscribe">,
  select: (view: View) => T,
): T {
  return useSyncExternalStore(
    timeline.subscribe,
    () => select(timeline.get()),
    () => select(ALL),
  )
}

export function useTimeline({
  today,
  width,
  side,
}: {
  /** Where today is, from the start of the timeline, in pixels. */
  today: number
  /** How wide the timeline is, in pixels. */
  width: number
  /** The element over the titles, whose width the titles cover. */
  side: () => HTMLElement | null
}) {
  const [scroller, setScroller] = useState<HTMLElement | null>(null)
  const [store] = useState(createViewStore)
  /** The width of the timeline that shows beside the titles. */
  const room = useCallback(
    (
      el: HTMLElement, // The element is there once the roadmap is.
    ) => Math.max(0, el.clientWidth - (side() as HTMLElement).offsetWidth),
    [side],
  )

  const read = useCallback(
    (el: HTMLElement) => {
      const from = Math.floor(el.scrollLeft / STEP) * STEP
      const to = from + Math.ceil(room(el) / STEP) * STEP
      store.set({ from, to })
    },
    [room, store],
  )

  useLayoutEffect(() => {
    if (!scroller) return
    const follow = () => read(scroller)
    scroller.addEventListener("scroll", follow, { passive: true })
    const resized = new ResizeObserver(follow)
    resized.observe(scroller)
    return () => {
      scroller.removeEventListener("scroll", follow)
      resized.disconnect()
    }
  }, [scroller, read])

  /** Where the last page press is still heading. */
  const aim = useRef<number | null>(null)

  // Once arrived, or taken over by the wheel or a finger, the next press starts from what shows.
  useLayoutEffect(() => {
    if (!scroller) return
    const forget = () => {
      aim.current = null
    }
    const over = ["scrollend", "wheel", "pointerdown"] as const
    for (const type of over) scroller.addEventListener(type, forget, { passive: true })
    return () => {
      for (const type of over) scroller.removeEventListener(type, forget)
    }
  }, [scroller])

  /** Scrolls the timeline as asked, once it is there; with `glide`, the styles may animate it. */
  const move = useCallback(
    (scroll: (el: HTMLElement) => void, glide: boolean) => {
      if (!scroller) return
      scroller.toggleAttribute("data-glide", glide)
      scroll(scroller)
      // Read at once: what is drawn should not wait for the scroll event.
      read(scroller)
    },
    [scroller, read],
  )

  /** Puts a place of the timeline a third of the way across what shows of it. */
  const goTo = useCallback(
    (x: number, glide = true) => {
      aim.current = null
      move((el) => {
        el.scrollLeft = Math.max(0, x - room(el) / 3)
      }, glide)
    },
    [move, room],
  )

  // Today is in view to begin with, and after a change of zoom.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new width is a new zoom
  useLayoutEffect(() => goTo(today, false), [goTo, width])

  return {
    ref: setScroller,
    get: store.get,
    subscribe: store.subscribe,
    goTo,
    goToToday: () => goTo(today),
    /** Puts a row a third of the way down, under the scale and its group's band. */
    showRow: (row: HTMLElement) =>
      move((el) => {
        const down = row.getBoundingClientRect().top - el.getBoundingClientRect().top
        el.scrollTop = Math.max(0, el.scrollTop + down - el.clientHeight / 3)
      }, true),
    /** Scrolls by most of a screen, back with -1 and forward with 1. */
    page: (way: -1 | 1) =>
      move((el) => {
        const next = (aim.current ?? el.scrollLeft) + way * room(el) * 0.8
        aim.current = Math.min(Math.max(0, next), el.scrollWidth - el.clientWidth)
        el.scrollLeft = aim.current
      }, true),
  }
}
