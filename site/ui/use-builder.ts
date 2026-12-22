import { useCallback, useEffect, useRef, useState } from "react"
import * as past from "../builder/history"
import { readPreset } from "../builder/preset"
import { decodeShare, sharedFrom } from "../builder/share"
import { type BuilderState, restore, serialize } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"

export interface Builder {
  state: BuilderState
  setState: (next: BuilderState) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** What to tell the reader of the last action on the whole. */
  notice: string
  announce: (notice: string) => void
}

/** A link's configuration, with the rows kept here when the fields are the same. */
const loaded = (mine: BuilderState, theirs: BuilderState): BuilderState =>
  mine.data &&
  theirs.data &&
  JSON.stringify(mine.data.fields) === JSON.stringify(theirs.data.fields)
    ? { ...theirs, data: mine.data }
    : theirs

/** A text field has its own undo. */
const writing = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && ["text", "search", ""].includes(target.type))

/** The builder's state, its history, kept in this browser. */
export function useBuilder(): Builder {
  // Read while first rendering: the builder is only drawn in the browser.
  const [history, setHistory] = useState(() =>
    past.historyOf(restore(localStorage.getItem(STORAGE_KEY))),
  )
  const [notice, announce] = useState("")
  const state = history.present
  const present = useRef(state)
  present.current = state
  const setState = useCallback((next: BuilderState) => {
    const at = Date.now()
    setHistory((h) => past.record(h, next, at))
  }, [])
  const undo = useCallback(() => setHistory(past.undo), [])
  const redo = useCallback(() => setHistory(past.redo), [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serialize(state))
    } catch {
      // No room, or a browser that refuses: the builder works, and forgets on leaving.
    }
  }, [state])

  useEffect(() => {
    const open = () => {
      const { href } = window.location
      const code = /#p=(.*)$/.exec(href)?.[1]
      // `#s=` is what links carried before preset codes.
      const packed = sharedFrom(href)
      if (code === undefined && packed === undefined) return
      // Once read, the address is the builder's own again.
      window.history.replaceState(null, "", window.location.pathname + window.location.search)
      const reading =
        code === undefined
          ? decodeShare(packed as string).then((state) => state && { state })
          : readPreset(code, present.current).then((read) => ("state" in read ? read : undefined))
      void reading.then((read) => {
        if (read) {
          const at = Date.now()
          setHistory((h) => past.record(h, loaded(h.present, read.state), at))
        }
        announce(
          read
            ? "Configuration du lien chargée. « Annuler » revient à la vôtre."
            : "Lien illisible.",
        )
      })
    }
    open()
    window.addEventListener("hashchange", open)
    return () => window.removeEventListener("hashchange", open)
  }, [])

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || writing(event.target)) return
      const key = event.key.toLowerCase()
      if (key !== "z" && key !== "y") return
      event.preventDefault()
      if (key === "y" || event.shiftKey) redo()
      else undo()
    }
    window.addEventListener("keydown", press)
    return () => window.removeEventListener("keydown", press)
  }, [undo, redo])

  return {
    state,
    setState,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    notice,
    announce,
  }
}
