import { useEffect, useState } from "react"
import { type BuilderState, restore, serialize } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"

/** The builder's state, kept in this browser. */
export function useBuilder(): [BuilderState, (next: BuilderState) => void] {
  // Read while first rendering: the builder is only drawn in the browser.
  const [state, setState] = useState(() => restore(localStorage.getItem(STORAGE_KEY)))
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, serialize(state))
  }, [state])
  return [state, setState]
}
