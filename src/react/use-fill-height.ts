"use client"

/** A box that takes the height left in the window, with what is above it growing or shrinking. */

import { useCallback, useState } from "react"

/** The space kept under the box, and the least height it takes. */
const BELOW = 16
const LEAST = 256

/** The height to give the box, and the ref to put on it. */
export function useFillHeight(): [number | undefined, (node: HTMLElement | null) => () => void] {
  const [height, setHeight] = useState<number>()
  const ref = useCallback((node: HTMLElement | null) => {
    // React calls a ref that returns its cleanup with an element only.
    const el = node as HTMLElement
    const resize = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(LEAST, window.innerHeight - top - BELOW))
    }
    resize()
    const above = new ResizeObserver(resize)
    above.observe(document.body)
    window.addEventListener("resize", resize)
    return () => {
      above.disconnect()
      window.removeEventListener("resize", resize)
    }
  }, [])
  return [height, ref]
}
