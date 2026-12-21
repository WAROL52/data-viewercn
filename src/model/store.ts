/** Saved views and dashboards (Q9, Q13, Q24): a pluggable store, with memory and storage backends. */
import type { DashboardDef } from "./dashboard.ts"
import type { Fields } from "./fields.ts"
import { parseState, serializeState, type ViewState } from "./state.ts"

export interface SavedView {
  id: string
  name: string
  /** The view's state as URL params (`layout=board&q=...`). */
  params: string
  autosave?: boolean
  dashboard?: DashboardDef
}
export interface StoreData {
  views: SavedView[]
  defaultId?: string
}
export interface ViewStore {
  list(): Promise<SavedView[]>
  getDefault(): Promise<SavedView | undefined>
  create(input: {
    name: string
    params?: string
    autosave?: boolean
    dashboard?: DashboardDef
  }): Promise<SavedView>
  rename(id: string, name: string): Promise<void>
  duplicate(id: string): Promise<SavedView>
  delete(id: string): Promise<void>
  reorder(ids: string[]): Promise<void>
  set(id: string, patch: Partial<Omit<SavedView, "id">>): Promise<void>
  setDefault(id: string | undefined): Promise<void>
}
export interface StoreBackend {
  load(): StoreData | undefined | Promise<StoreData | undefined>
  save(data: StoreData): void | Promise<void>
}

export function createViewStore(backend: StoreBackend): ViewStore {
  let data: StoreData | undefined
  const current = async (): Promise<StoreData> => {
    data ??= (await backend.load()) ?? { views: [] }
    return data
  }
  const commit = async (next: StoreData): Promise<void> => {
    data = next
    await backend.save(structuredClone(next))
  }
  const find = (d: StoreData, id: string): SavedView => {
    const view = d.views.find((v) => v.id === id)
    if (!view) throw new Error(`View not found: ${id}`)
    return view
  }
  const freshId = (d: StoreData): string => {
    let n = 1
    while (d.views.some((v) => v.id === `v${n}`)) n++
    return `v${n}`
  }
  const add = async (input: Omit<SavedView, "id">): Promise<SavedView> => {
    const d = await current()
    const view = { ...input, id: freshId(d) }
    await commit({ ...d, views: [...d.views, view] })
    return structuredClone(view)
  }
  return {
    list: async () => structuredClone((await current()).views),
    getDefault: async () => {
      const d = await current()
      const view = d.views.find((v) => v.id === d.defaultId)
      return view && structuredClone(view)
    },
    create: (input) => add({ ...input, params: input.params ?? "" }),
    rename: async (id, name) => {
      const d = await current()
      find(d, id)
      await commit({ ...d, views: d.views.map((v) => (v.id === id ? { ...v, name } : v)) })
    },
    duplicate: async (id) => {
      const { id: _id, ...source } = find(await current(), id)
      return add({ ...structuredClone(source), name: `${source.name} (copy)` })
    },
    delete: async (id) => {
      const d = await current()
      find(d, id)
      await commit({
        views: d.views.filter((v) => v.id !== id),
        ...(d.defaultId && d.defaultId !== id ? { defaultId: d.defaultId } : {}),
      })
    },
    reorder: async (ids) => {
      const d = await current()
      const known = ids.map((id) => find(d, id))
      await commit({ ...d, views: [...known, ...d.views.filter((v) => !ids.includes(v.id))] })
    },
    set: async (id, patch) => {
      const d = await current()
      find(d, id)
      await commit({ ...d, views: d.views.map((v) => (v.id === id ? { ...v, ...patch, id } : v)) })
    },
    setDefault: async (id) => {
      const d = await current()
      if (id !== undefined) find(d, id)
      const { defaultId: _old, ...rest } = d
      await commit(id === undefined ? rest : { ...rest, defaultId: id })
    },
  }
}

export function createMemoryViewStore(initial: StoreData = { views: [] }): ViewStore {
  let saved: StoreData | undefined = structuredClone(initial)
  return createViewStore({
    load: () => saved,
    save: (d) => {
      saved = d
    },
  })
}

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Persists in a `localStorage`-like object. Invalid stored JSON is treated as empty. */
export function createStorageViewStore(
  storage: KeyValueStorage,
  key = "data-viewercn:views",
): ViewStore {
  return createViewStore({
    load: () => {
      try {
        const parsed = JSON.parse(storage.getItem(key) ?? "") as StoreData
        return Array.isArray(parsed.views) ? parsed : undefined
      } catch {
        return undefined
      }
    },
    save: (d) => storage.setItem(key, JSON.stringify(d)),
  })
}

/** What a saved view stores of a state: everything but which view and which item are open. */
export function viewParams(state: ViewState): string {
  // Closed groups are how one is reading the view, not what the view is.
  const { view: _view, item: _item, closed: _closed, ...rest } = state
  return serializeState(rest).toString()
}

/** True when the state differs from what the saved view stores (the tab shows "modified"). */
export function isModified(view: SavedView, state: ViewState, fields: Fields): boolean {
  return viewParams(parseState(new URLSearchParams(view.params), fields)) !== viewParams(state)
}
