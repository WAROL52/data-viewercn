import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createHistoryAdapter,
  createMemoryUrlAdapter,
  type HistoryWindow,
  mergeParams,
} from "./url-adapter.ts"

function fakeWindow(search: string) {
  const calls: string[] = []
  let popstate: (() => void) | undefined
  const win: HistoryWindow = {
    location: { pathname: "/projects", search },
    history: {
      pushState: (_d, _u, url) => void calls.push(`push ${url}`),
      replaceState: (_d, _u, url) => void calls.push(`replace ${url}`),
    },
    addEventListener: (_t, l) => {
      popstate = l
    },
    removeEventListener: () => {
      popstate = undefined
    },
  }
  return { win, calls, fire: () => popstate?.(), hasListener: () => popstate !== undefined }
}

test("mergeParams keeps foreign params and replaces owned ones", () => {
  const merged = mergeParams(
    new URLSearchParams("page=2&q=old&layout=board"),
    new URLSearchParams("q=new"),
  )
  assert.equal(merged.toString(), "page=2&q=new")
})

test("the history adapter pushes, replaces and notifies", () => {
  const { win, calls, fire, hasListener } = fakeWindow("?page=2&q=old")
  const adapter = createHistoryAdapter(win)
  assert.equal(adapter.read().get("q"), "old")
  let n = 0
  const off = adapter.subscribe(() => n++)
  const off2 = adapter.subscribe(() => n++)
  assert.equal(hasListener(), true)
  adapter.write(new URLSearchParams("q=new"))
  adapter.write(new URLSearchParams(), "replace")
  assert.deepEqual(calls, ["push /projects?page=2&q=new", "replace /projects?page=2"])
  fire()
  assert.equal(n, 6)
  off()
  assert.equal(hasListener(), true)
  off2()
  assert.equal(hasListener(), false)
  const bare = createHistoryAdapter(fakeWindow("").win)
  bare.write(new URLSearchParams())
})

test("the memory adapter keeps its own params", () => {
  const adapter = createMemoryUrlAdapter("a=1&q=x")
  let n = 0
  const off = adapter.subscribe(() => n++)
  adapter.write(new URLSearchParams("q=y"))
  assert.equal(adapter.read().toString(), "a=1&q=y")
  assert.equal(n, 1)
  off()
  adapter.write(new URLSearchParams())
  assert.equal(n, 1)
  assert.equal(createMemoryUrlAdapter().read().toString(), "")
})
