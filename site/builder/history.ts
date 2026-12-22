/** What was done, to undo it and do it again. */
import type { BuilderState } from "./state"

export interface History {
  past: BuilderState[]
  present: BuilderState
  future: BuilderState[]
  /** What the last step changed, and when: a run of the same is one step. */
  last?: { changed: string; at: number }
}

const LIMIT = 100
const RUN = 700

export const historyOf = (present: BuilderState): History => ({ past: [], present, future: [] })

/** The parts two states differ on, down to the setting or the text. */
function changed(from: unknown, to: unknown, depth: number, path: string): string[] {
  if (from === to) return []
  if (depth === 0 || typeof from !== "object" || typeof to !== "object" || !from || !to)
    return [path]
  const a = from as Record<string, unknown>
  const b = to as Record<string, unknown>
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) =>
    changed(a[key], b[key], depth - 1, `${path}.${key}`),
  )
}

export function record(history: History, next: BuilderState, at: number): History {
  if (next === history.present) return history
  const parts = changed(history.present, next, 3, "")
  const what = parts.join()
  // A slider or typing changes one thing, again and again.
  const run = parts.length === 1 && history.last?.changed === what && at - history.last.at < RUN
  return {
    past: run ? history.past : [...history.past, history.present].slice(-LIMIT),
    present: next,
    future: [],
    last: { changed: what, at },
  }
}

export function undo(history: History): History {
  const present = history.past.at(-1)
  if (!present) return history
  return {
    past: history.past.slice(0, -1),
    present,
    future: [history.present, ...history.future],
  }
}

export function redo(history: History): History {
  const [present, ...future] = history.future
  if (!present) return history
  return { past: [...history.past, history.present], present, future }
}
