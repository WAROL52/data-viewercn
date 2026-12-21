"use client"

/** Loads more when the end of what there is scrolls into view. */
import { type RefObject, useEffect, useRef } from "react"

/** The nearest ancestor that scrolls down, if any: the page otherwise. */
function scrollerOf(element: Element): Element | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at
  }
  return null
}

export function useWhenSeen(
  loading: boolean,
  loadMore: () => void,
  /** Runs instead where nothing can be watched. */
  unwatched?: () => void,
): RefObject<HTMLDivElement | null> {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Nothing to watch once everything is there.
    if (loading || !end.current) return
    if (typeof IntersectionObserver === "undefined") return unwatched?.()
    // A new observer says where the end is now, also after a page that left it in view.
    // What a jump left above counts as seen too: nothing would report it otherwise.
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMore()
      },
      { root: scrollerOf(end.current), rootMargin: "1000000px 0px 200px 0px" },
    )
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [loading, loadMore, unwatched])
  return end
}
