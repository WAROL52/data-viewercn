import assert from "node:assert/strict"
import { test } from "node:test"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import {
  byText,
  click,
  fields,
  flush,
  items,
  press,
  q,
  qa,
  render,
  setValue,
  submit,
} from "./react-harness.test.ts"
import { ViewTabs } from "./react-tabs.ts"
import { defaultState, type ViewState } from "./state.ts"
import { createMemoryViewStore, type SavedView } from "./store.ts"

const seed = (): SavedView[] => [
  { id: "v1", name: "All", params: "" },
  { id: "v2", name: "Board", params: "layout=board&group=team" },
  { id: "v3", name: "Auto", params: "q=todo", autosave: true },
]
const props = (state: ViewState, extra: Partial<DataViewerProps> = {}): DataViewerProps => ({
  fields,
  data: items,
  state,
  today: "2026-03-10",
  layouts: {},
  ...extra,
})

async function mount(state: ViewState, views = seed(), defaultId?: string) {
  const store = createMemoryViewStore({ views, ...(defaultId ? { defaultId } : {}) })
  const seen: ViewState[] = []
  const r = render(
    h(
      DataViewer,
      props(state, { onStateChange: (s) => void seen.push(s), children: h(ViewTabs, { store }) }),
    ),
  )
  await flush()
  return { ...r, store, seen }
}
const menuItem = (c: HTMLElement, tab: number, label: string): HTMLElement =>
  byText(qa(c, ".dv-tab")[tab] as HTMLElement, "button", label)

test("tabs list the saved views, mark the active one and open it on click", async () => {
  const { container, seen } = await mount(
    { ...defaultState(), view: "v2", layout: "board", group: "team" },
    seed(),
    "v1",
  )
  assert.deepEqual(
    qa(container, ".dv-tab").map((t) => t.getAttribute("aria-selected")),
    ["false", "true", "false"],
  )
  assert.match(qa(container, ".dv-tab")[0]?.textContent ?? "", /All ★/)
  assert.ok(qa(container, ".dv-tab em").length === 0)
  click(q(qa(container, ".dv-tab")[2] as HTMLElement, "a"))
  assert.equal(seen[0]?.view, "v3")
  assert.equal(seen[0]?.q, "todo")
})

test("a changed state shows modified, and autosave writes it back", async () => {
  const { container, store } = await mount({
    ...defaultState(),
    view: "v2",
    layout: "board",
    group: "status",
  })
  assert.match(q(container, ".dv-tab em").textContent ?? "", /modified/)
  assert.equal((await store.list())[1]?.params, "layout=board&group=team")
  const auto = await mount({ ...defaultState(), view: "v3", q: "done" })
  await flush()
  assert.equal((await auto.store.list())[2]?.params, "q=done")
})

test("the menu saves, saves as new, discards, creates, duplicates and sets the default", async () => {
  const { container, store, seen } = await mount({ ...defaultState(), view: "v2", layout: "chart" })
  click(menuItem(container, 1, "Save view"))
  await flush()
  assert.equal((await store.list())[1]?.params, "layout=chart")
  click(menuItem(container, 1, "Discard changes"))
  assert.equal(seen.at(-1)?.layout, "chart")
  click(menuItem(container, 1, "Save as new view"))
  await flush()
  assert.equal((await store.list()).length, 4)
  click(menuItem(container, 1, "Duplicate"))
  await flush()
  assert.equal((await store.list()).length, 5)
  click(menuItem(container, 0, "Set as default"))
  await flush()
  assert.equal((await store.getDefault())?.id, "v1")
  assert.match(qa(container, ".dv-tab")[0]?.textContent ?? "", /★/)
  click(menuItem(container, 0, "Autosave"))
  await flush()
  assert.equal((await store.list())[0]?.autosave, true)
  click(q(container, ".dv-tab-new"))
  await flush()
  assert.equal((await store.list()).length, 6)
})

test("the menu reorders, renames and deletes with a confirmation", async () => {
  const { container, store } = await mount({ ...defaultState(), view: "v1" })
  assert.equal((menuItem(container, 0, "Move left") as HTMLButtonElement).disabled, true)
  assert.equal((menuItem(container, 2, "Move right") as HTMLButtonElement).disabled, true)
  click(menuItem(container, 1, "Move left"))
  await flush()
  assert.deepEqual(
    (await store.list()).map((v) => v.id),
    ["v2", "v1", "v3"],
  )
  click(menuItem(container, 1, "Move right"))
  await flush()
  assert.deepEqual(
    (await store.list()).map((v) => v.id),
    ["v2", "v3", "v1"],
  )
  click(menuItem(container, 0, "Rename"))
  const input = q(container, 'form input[name="name"]')
  setValue(input, "Renamed")
  submit(q(container, ".dv-tab form"))
  await flush()
  assert.equal((await store.list())[0]?.name, "Renamed")
  click(menuItem(container, 1, "Delete"))
  click(menuItem(container, 1, "Confirm delete"))
  await flush()
  assert.deepEqual(
    (await store.list()).map((v) => v.id),
    ["v2", "v1"],
  )
  press(container, "a")
})

test("without a store the tabs start from the server-rendered views", async () => {
  const store = createMemoryViewStore({ views: seed() })
  const { container } = render(
    h(
      DataViewer,
      props(defaultState(), {
        children: h(ViewTabs, { store, initialViews: [seed()[0] as SavedView] }),
      }),
    ),
  )
  assert.equal(qa(container, ".dv-tab").length, 1)
  await flush()
  assert.equal(qa(container, ".dv-tab").length, 3)
})
