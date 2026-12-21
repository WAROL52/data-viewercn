"use client"

/** A box that takes the height left in the window, with what is above it growing or shrinking. */

import { createContext, useCallback, useContext } from "react"

/** The space kept under the box, and the least height it takes. */
const BELOW = 16
const LEAST = 256

/** Set where a box has a height of its own, as in a dashboard block: the window says nothing then. */
export const Boxed = createContext(false)

/**
 * The ref to put on the box. It writes the height on the element itself: kept in React state, it
 * would render every card or row of the box a second time, in one long task.
 */
export function useFillHeight(): (node: HTMLElement | null) => () => void {
  const boxed = useContext(Boxed)
  return useCallback(
    (node: HTMLElement | null) => {
      // React calls a ref that returns its cleanup with an element only.
      const el = node as HTMLElement
      const resize = () => {
        const top = el.getBoundingClientRect().top + window.scrollY
        // The page status of a view stays in sight, under the box.
        const status = el
          .closest('[data-slot="viewer"]')
          ?.querySelector<HTMLElement>('[data-slot="dv-pages"]')
        const under = status ? status.offsetHeight + BELOW : 0
        if (!boxed)
          el.style.height = `${Math.max(LEAST, window.innerHeight - top - BELOW - under)}px`
      }
      resize()
      const above = new ResizeObserver(resize)
      above.observe(document.body)
      window.addEventListener("resize", resize)
      return () => {
        above.disconnect()
        window.removeEventListener("resize", resize)
      }
    },
    [boxed],
  )
}
