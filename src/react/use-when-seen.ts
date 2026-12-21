"use client"

/** Loads more when the end of what there is scrolls into view. */
import { type RefObject, useEffect, useRef } from "react"

export function useWhenSeen(
  loading: boolean,
  loadMore: () => void,
): RefObject<HTMLDivElement | null> {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Nothing to watch once everything is there.
    if (loading || !end.current) return
    // A new observer says where the end is now, also after a page that left it in view.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) loadMore()
    })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [loading, loadMore])
  return end
}
