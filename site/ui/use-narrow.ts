import { useSyncExternalStore } from "react"

const QUERY = "(max-width: 63.999rem)"

const subscribe = (changed: () => void) => {
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener("change", changed)
  return () => media?.removeEventListener("change", changed)
}

const read = () => window.matchMedia?.(QUERY).matches === true

/** Whether the screen has no room for a sidebar beside the preview. */
export const useNarrow = (): boolean => useSyncExternalStore(subscribe, read)
