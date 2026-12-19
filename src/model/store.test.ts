import assert from "node:assert/strict"
import { test } from "vitest"
import { field } from "./fields.ts"
import { defaultState } from "./state.ts"
import {
  createMemoryViewStore,
  createStorageViewStore,
  isModified,
  type KeyValueStorage,
} from "./store.ts"

test("create, list, rename, set and duplicate", async () => {
  const store = createMemoryViewStore()
  const a = await store.create({ name: "All" })
  const b = await store.create({ name: "Board", params: "layout=board", autosave: true })
  assert.deepEqual([a.id, b.id], ["v1", "v2"])
  assert.equal(a.params, "")
  await store.rename("v1", "Everything")
  await store.set("v2", { params: "layout=chart", id: "x" } as never)
  const copy = await store.duplicate("v2")
  assert.equal(copy.name, "Board (copy)")
  assert.equal(copy.params, "layout=chart")
  assert.equal(copy.id, "v3")
  const list = await store.list()
  assert.deepEqual(
    list.map((v) => [v.id, v.name]),
    [
      ["v1", "Everything"],
      ["v2", "Board"],
      ["v3", "Board (copy)"],
    ],
  )
  ;(list[0] as { name: string }).name = "mutated"
  assert.equal((await store.list())[0]?.name, "Everything")
})

test("delete, reorder and default", async () => {
  const store = createMemoryViewStore({
    views: [
      { id: "v1", name: "a", params: "" },
      { id: "v2", name: "b", params: "" },
      { id: "v3", name: "c", params: "" },
    ],
    defaultId: "v2",
  })
  assert.equal((await store.getDefault())?.id, "v2")
  await store.reorder(["v3", "v1"])
  assert.deepEqual(
    (await store.list()).map((v) => v.id),
    ["v3", "v1", "v2"],
  )
  await store.delete("v1")
  assert.equal((await store.getDefault())?.id, "v2")
  await store.delete("v2")
  assert.equal(await store.getDefault(), undefined)
  await store.setDefault("v3")
  assert.equal((await store.getDefault())?.id, "v3")
  await store.setDefault(undefined)
  assert.equal(await store.getDefault(), undefined)
  await store.setDefault("v3")
  await store.delete("v3")
  assert.deepEqual(await store.list(), [])
  assert.equal((await store.create({ name: "n" })).id, "v1")
})

test("unknown ids throw", async () => {
  const store = createMemoryViewStore()
  for (const run of [
    () => store.rename("x", "y"),
    () => store.duplicate("x"),
    () => store.delete("x"),
    () => store.reorder(["x"]),
    () => store.set("x", {}),
    () => store.setDefault("x"),
  ]) {
    await assert.rejects(run, /View not found: x/)
  }
})

test("the storage store persists and survives bad data", async () => {
  const bag = new Map<string, string>()
  const storage: KeyValueStorage = {
    getItem: (k) => bag.get(k) ?? null,
    setItem: (k, v) => void bag.set(k, v),
  }
  const store = createStorageViewStore(storage)
  await store.create({ name: "Saved", params: "q=x" })
  const again = createStorageViewStore(storage)
  assert.equal((await again.list())[0]?.name, "Saved")
  assert.ok(bag.has("data-viewercn:views"))
  bag.set("k", "not json")
  assert.deepEqual(await createStorageViewStore(storage, "k").list(), [])
  bag.set("k", '{"views":3}')
  assert.deepEqual(await createStorageViewStore(storage, "k").list(), [])
})

test("isModified compares canonical states", () => {
  const fields = { status: field.text() }
  const view = { id: "v1", name: "a", params: "q=a&layout=board" }
  assert.equal(isModified(view, { ...defaultState(), layout: "board", q: "a" }, fields), false)
  assert.equal(isModified(view, { ...defaultState(), layout: "board", q: "b" }, fields), true)
})

test("isModified ignores which view and which item are open", () => {
  const fields = { status: field.text() }
  const view = { id: "v1", name: "a", params: "layout=board" }
  const state = { ...defaultState(), layout: "board" as const, view: "v1", item: "3" }
  assert.equal(isModified(view, state, fields), false)
})
