"use client"

/**
 * A column of the board renders its first cards, and more as its end comes into sight: what is
 * out of reach costs nothing, and the cards already there stay, to drag and to move among.
 */
import { type ReactNode, useCallback, useRef, useState } from "react"
import type { Item } from "../model/fields.ts"
import { useWhenSeen } from "./use-when-seen.ts"

/** The cards a column renders at first, and how many more each time. */
const FIRST = 12
const STEP = 30

export function useReveal() {
  const [reached, setReached] = useState<Record<string, number>>({})
  // The card pressed or focused last: it stays, wherever a move takes it in its column.
  const held = useRef<string>(undefined)
  const grow = useCallback((list: string, to: number): void => {
    setReached((all) => ({ ...all, [list]: to }))
  }, [])
  const more = useCallback((list: string, limit: number) => grow(list, limit + STEP), [grow])
  return {
    held,
    grow,
    /** Renders the next cards of a list. */
    more,
    /** How many cards of a list are rendered. */
    limit: (list: string): number => reached[list] ?? FIRST,
    /** The cards of a list to render. */
    shown: (list: string, cards: Item[]): Item[] =>
      cards.filter(
        (card, index) => index < (reached[list] ?? FIRST) || String(card.id) === held.current,
      ),
  }
}

/** The end of the cards rendered, when a column has more. */
export function Reveal({
  list,
  limit,
  total,
  onReach,
}: {
  list: string
  limit: number
  total: number
  onReach: (list: string, to: number) => void
}): ReactNode {
  const more = useCallback(() => onReach(list, limit + STEP), [onReach, list, limit])
  const all = useCallback(() => onReach(list, total), [onReach, list, total])
  const end = useWhenSeen(false, more, all)
  return <div ref={end} data-slot="dv-reveal" />
}
