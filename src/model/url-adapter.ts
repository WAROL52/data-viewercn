/** Where the view state lives (Q6). The core never touches `window`: adapters are handed one. */
import { STATE_KEYS } from "./state.ts"

export interface UrlAdapter {
  /** The current URL params. */
  read(): URLSearchParams
  /** Replaces the params this schema owns and leaves every other param alone. */
  write(params: URLSearchParams, mode?: "push" | "replace"): void
  subscribe(listener: () => void): () => void
}

export interface HistoryWindow {
  location: { pathname: string; search: string }
  history: {
    pushState(data: unknown, unused: string, url: string): void
    replaceState(data: unknown, unused: string, url: string): void
  }
  addEventListener(type: "popstate", listener: () => void): void
  removeEventListener(type: "popstate", listener: () => void): void
}

export function mergeParams(current: URLSearchParams, next: URLSearchParams): URLSearchParams {
  const merged = new URLSearchParams()
  for (const [k, v] of current) if (!STATE_KEYS.some((s) => s === k)) merged.append(k, v)
  for (const [k, v] of next) merged.append(k, v)
  return merged
}

/** The browser's History API: back and forward work, and links can be shared. */
export function createHistoryAdapter(win: HistoryWindow): UrlAdapter {
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const l of listeners) l()
  }
  return {
    read: () => new URLSearchParams(win.location.search),
    write(params, mode = "push") {
      const query = mergeParams(new URLSearchParams(win.location.search), params).toString()
      const url = win.location.pathname + (query ? `?${query}` : "")
      if (mode === "replace") win.history.replaceState(null, "", url)
      else win.history.pushState(null, "", url)
      notify()
    },
    subscribe(listener) {
      if (listeners.size === 0) win.addEventListener("popstate", notify)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) win.removeEventListener("popstate", notify)
      }
    },
  }
}

/** An in-memory URL, for tests, demos and server rendering. */
export function createMemoryUrlAdapter(search = ""): UrlAdapter {
  let params = new URLSearchParams(search)
  const listeners = new Set<() => void>()
  return {
    read: () => new URLSearchParams(params),
    write(next) {
      params = mergeParams(params, next)
      for (const l of listeners) l()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
