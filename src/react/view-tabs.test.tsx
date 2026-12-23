import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test, vi } from "vitest"
import { field } from "../model/fields"
import { createMemoryViewStore } from "../model/store"
import { createMemoryUrlAdapter } from "../model/url-adapter"
import { Harness } from "./harness"
import { Toolbar } from "./toolbar"
import { ViewTabs } from "./view-tabs"

const fields = { title: field.text({ label: "Title" }) }
const items = [{ id: 1, title: "Login" }]

/** The "…" of the open view that the keys and a screen reader have. */
const options = () => screen.getByRole("button", { name: /^Options for/ })

/** The "…" on a tab, which is for the pointer. */
const onTab = (name: string) =>
  document.querySelector(`[aria-hidden="true"][aria-label="Options for ${name}"]`) as HTMLElement

async function setup(search = "") {
  const store = createMemoryViewStore({
    views: [
      { id: "v1", name: "Board", params: "layout=board" },
      { id: "v2", name: "Plan", params: "layout=roadmap" },
    ],
  })
  const adapter = createMemoryUrlAdapter(search)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ViewTabs store={store} />
      <Toolbar />
    </Harness>,
  )
  await screen.findByRole("tab", { name: /Board/ })
  return { store, adapter, user }
}

test("each saved view is a tab, and choosing one applies it to the URL", async () => {
  const { adapter, user } = await setup()
  await user.click(screen.getByRole("tab", { name: "Plan" }))
  expect(adapter.read().get("layout")).toBe("roadmap")
  expect(adapter.read().get("view")).toBe("v2")
})

test("a modified view says so, and Save changes stores the current state", async () => {
  const { store, user } = await setup("view=v1&layout=board&q=bug")
  expect(screen.getByRole("tab", { name: /Board/ }).textContent).toContain("modified")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Save changes" }))
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=bug"))
})

test("discard goes back to the saved state", async () => {
  const { adapter, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Discard changes" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Discard changes" }))
  await waitFor(() => expect(adapter.read().get("q")).toBeNull())
})

test("a new view saves the current state and becomes the current one", async () => {
  const { adapter, store, user } = await setup("layout=chart")
  await user.click(screen.getByRole("button", { name: "New view" }))
  await user.click(screen.getByRole("menuitem", { name: "Board" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(3))
  expect((await store.list())[2]).toMatchObject({ name: "View 3", params: "layout=board" })
  await waitFor(() => expect(adapter.read().get("view")).toBe("v3"))
  expect(adapter.read().get("layout")).toBe("board")
})

test("rename, duplicate and set default go through the store", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await user.clear(name)
  await user.type(name, "Kanban{Enter}")
  await screen.findByRole("tab", { name: /Kanban/ })
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Duplicate" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(3))
  await user.click(options())
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Set as default" }))
  await waitFor(async () => expect((await store.getDefault())?.id).toBe("v3"))
})

test("renaming to nothing keeps the name", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await user.clear(name)
  await user.type(name, "{Enter}")
  expect((await store.list())[0]?.name).toBe("Board")
})

test("deleting asks first, and only a yes deletes", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(await store.list()).toHaveLength(2)
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const again = await screen.findByRole("alertdialog")
  await user.click(within(again).getByRole("button", { name: "Delete" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
})

test("the options of the open view are one tab stop, those on the tabs for the pointer", async () => {
  await setup("view=v1&layout=board")
  expect(screen.getAllByRole("button", { name: /^Options for/ })).toEqual([options()])
  expect(options().getAttribute("aria-label")).toBe("Options for Board")
  expect(options().closest("[role=tablist]") === null).toBe(true)
  for (const name of ["Board", "Plan"]) expect(onTab(name).getAttribute("tabindex")).toBe("-1")
})

test("the options of another tab act on that view, without opening it", async () => {
  const { store, adapter, user } = await setup("view=v1&layout=board&q=bug")
  const plan = () => user.click(onTab("Plan"))
  await plan()
  expect(screen.queryByRole("menuitem", { name: "Save as new view" }) === null).toBe(true)
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Autosave" }))
  await waitFor(async () => expect((await store.list())[1]?.autosave).toBe(true))
  expect((await store.list())[1]?.params).toBe("layout=roadmap")
  expect(adapter.read().get("view")).toBe("v1")
  await plan()
  await user.click(screen.getByRole("menuitem", { name: "Duplicate" }))
  // Moving to the copy would drop the unsaved search of the open view.
  await answer(user, "Don't save")
  await waitFor(() => expect(adapter.read().get("view")).toBe("v3"))
  expect((await store.list())[2]).toMatchObject({ name: "Plan (copy)", params: "layout=roadmap" })
})

test("Rename puts the focus in the name field", async () => {
  const { user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await waitFor(() => expect(document.activeElement === name).toBe(true))
})

test("deleting the view being renamed closes the form", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
  await waitFor(() => expect(screen.queryByRole("textbox", { name: "Rename" }) === null).toBe(true))
})

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent)

test("each tab carries the icon of its layout", async () => {
  await setup()
  const icons = screen.getAllByRole("tab").map((tab) => tab.querySelector("svg")?.classList)
  expect(icons[0]?.contains("lucide-square-kanban")).toBe(true)
  expect(icons[1]?.contains("lucide-chart-gantt")).toBe(true)
})

test("only a modified view offers to save or discard", async () => {
  const { user } = await setup("view=v1&layout=board")
  await user.click(options())
  expect(screen.queryByRole("menuitem", { name: "Save changes" }) === null).toBe(true)
  expect(screen.queryByRole("menuitem", { name: "Discard changes" }) === null).toBe(true)
})

test("duplicate view copies what is shown, next to its source", async () => {
  const { store, adapter, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(screen.getByRole("button", { name: "New view" }))
  await user.click(screen.getByRole("menuitem", { name: "Duplicate view" }))
  await waitFor(() => expect(tabNames()).toHaveLength(3))
  await waitFor(() => expect(adapter.read().get("view")).toBe("v3"))
  const views = await store.list()
  expect(views.map((v) => v.id)).toEqual(["v1", "v3", "v2"])
  expect(views[1]).toMatchObject({ name: "Board (copy)", params: "layout=board&q=bug" })
  expect(views[0]?.params).toBe("layout=board")
})

test("without a current view there is nothing to duplicate", async () => {
  const { user } = await setup()
  await user.click(screen.getByRole("button", { name: "New view" }))
  const item = screen.getByRole("menuitem", { name: "Duplicate view" })
  expect(item.getAttribute("aria-disabled")).toBe("true")
})

test("save as new view keeps the original and moves to the copy", async () => {
  const { store, adapter, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Save as new view" }))
  await waitFor(() => expect(adapter.read().get("view")).toBe("v3"))
  const views = await store.list()
  expect(views.map((v) => v.id)).toEqual(["v1", "v3", "v2"])
  expect(views[0]?.params).toBe("layout=board")
  expect(views[1]?.params).toContain("q=bug")
})

test("move right and move left reorder the views, and stop at the ends", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  const open = () => user.click(options())
  await open()
  const left = screen.getByRole("menuitem", { name: "Move left" })
  expect(left.getAttribute("aria-disabled")).toBe("true")
  await user.click(screen.getByRole("menuitem", { name: "Move right" }))
  await waitFor(() => expect(tabNames()).toEqual(["Plan", "Board"]))
  expect((await store.list()).map((v) => v.id)).toEqual(["v2", "v1"])
  await open()
  const right = screen.getByRole("menuitem", { name: "Move right" })
  expect(right.getAttribute("aria-disabled")).toBe("true")
  await user.click(screen.getByRole("menuitem", { name: "Move left" }))
  await waitFor(() => expect(tabNames()).toEqual(["Board", "Plan"]))
})

test("a double click renames a tab in place, and Escape keeps the name", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.dblClick(screen.getByRole("tab", { name: "Plan" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  expect(document.activeElement === name).toBe(true)
  await user.clear(name)
  await user.type(name, "Next{Escape}")
  await waitFor(() => expect(screen.queryByRole("textbox") === null).toBe(true))
  expect((await store.list())[1]?.name).toBe("Plan")
  await user.dblClick(screen.getByRole("tab", { name: "Plan" }))
  const again = screen.getByRole("textbox", { name: "Rename" })
  await user.clear(again)
  await user.type(again, "Next{Enter}")
  await screen.findByRole("tab", { name: "Next" })
})

test("autosave stores each change of its view, and nothing on a switch of views", async () => {
  const { store, adapter, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(options())
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Autosave" }))
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=bug"))
  expect((await store.list())[0]?.autosave).toBe(true)
  adapter.write(new URLSearchParams("view=v1&layout=board&q=login"), "push")
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=login"))
  await user.click(screen.getByRole("tab", { name: "Plan" }))
  await user.click(screen.getByRole("tab", { name: "Board" }))
  expect((await store.list())[1]?.params).toBe("layout=roadmap")
  await user.click(options())
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Autosave" }))
  await waitFor(async () => expect((await store.list())[0]?.autosave).toBe(false))
})

test("unchecking the default view leaves no default", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  const toggle = async () => {
    await user.click(options())
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Set as default" }))
  }
  await toggle()
  await waitFor(async () => expect((await store.getDefault())?.id).toBe("v1"))
  await toggle()
  await waitFor(async () => expect(await store.getDefault()).toBeUndefined())
})

test("without URL parameters, the default view loads in place of the history entry", async () => {
  const store = createMemoryViewStore({
    views: [{ id: "v2", name: "Plan", params: "layout=roadmap" }],
    defaultId: "v2",
  })
  const adapter = createMemoryUrlAdapter("")
  const write = vi.spyOn(adapter, "write")
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ViewTabs store={store} />
    </Harness>,
  )
  await waitFor(() => expect(adapter.read().get("view")).toBe("v2"))
  expect(adapter.read().get("layout")).toBe("roadmap")
  expect(write.mock.calls.map((call) => call[1])).toEqual(["replace"])
})

test("deleting the current view selects and focuses its neighbor", async () => {
  const { adapter, user } = await setup("view=v2&layout=roadmap")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  await waitFor(() => expect(adapter.read().get("view")).toBe("v1"))
  await waitFor(() =>
    expect(document.activeElement === screen.getByRole("tab", { name: "Board" })).toBe(true),
  )
})

test("deleting the only view leaves no tab and no menu", async () => {
  const store = createMemoryViewStore({ views: [{ id: "v1", name: "Board", params: "" }] })
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("view=v1")}>
      <ViewTabs store={store} />
    </Harness>,
  )
  await user.click(await screen.findByRole("button", { name: "Options for Board" }))
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  await waitFor(() => expect(screen.queryAllByRole("tab")).toHaveLength(0))
  expect(screen.queryByRole("button", { name: /^Options for/ }) === null).toBe(true)
})

test.each(["{Enter}", "{Escape}"])("%s ends a rename with the focus on its tab", async (key) => {
  const { user } = await setup("view=v1&layout=board")
  await user.click(options())
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await waitFor(() => expect(document.activeElement === name).toBe(true))
  await user.type(name, key)
  await waitFor(() =>
    expect(document.activeElement === screen.getByRole("tab", { name: "Board" })).toBe(true),
  )
})

test("leaving the name field for another control keeps the focus there", async () => {
  const { user } = await setup("view=v1&layout=board")
  await user.dblClick(screen.getByRole("tab", { name: "Board" }))
  const trigger = screen.getByRole("button", { name: "New view" })
  await user.click(trigger)
  await waitFor(() => expect(screen.queryByRole("textbox") === null).toBe(true))
  expect(screen.queryByRole("menuitem", { name: "Duplicate view" }) === null).toBe(false)
})

test("a drag shows the new order as it goes, and stores it on release", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  const board = screen.getByRole("tab", { name: "Board" })
  await user.pointer([
    { keys: "[MouseLeft>]", target: board, coords: { x: 0, y: 0 } },
    { coords: { x: 200, y: 0 } },
  ])
  await waitFor(() => expect(tabNames()).toEqual(["Plan", "Board"]))
  expect((await store.list()).map((v) => v.id)).toEqual(["v1", "v2"])
  await user.pointer("[/MouseLeft]")
  await waitFor(async () => expect((await store.list()).map((v) => v.id)).toEqual(["v2", "v1"]))
})

test("New view stays out of the scrolling tabs, so it is always in sight", async () => {
  await setup()
  const scroller = document.querySelector('[data-slot="dv-strip-scroller"]') as HTMLElement
  expect(within(scroller).queryAllByRole("tab")).toHaveLength(2)
  expect(scroller.contains(screen.getByRole("button", { name: "New view" }))).toBe(false)
})

type User = ReturnType<typeof userEvent.setup>

/** Answers the question about unsaved changes. */
async function answer(user: User, button: string) {
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: button }))
  await waitFor(() => expect(screen.queryByRole("alertdialog") === null).toBe(true))
}

const leaving: [string, (user: User) => Promise<void>, string][] = [
  ["another tab", (user) => user.click(screen.getByRole("tab", { name: "Plan" })), "v2"],
  [
    "a new view",
    async (user) => {
      await user.click(screen.getByRole("button", { name: "New view" }))
      await user.click(screen.getByRole("menuitem", { name: "Chart" }))
    },
    "v3",
  ],
  [
    "a copy of another view",
    async (user) => {
      await user.click(onTab("Plan"))
      await user.click(screen.getByRole("menuitem", { name: "Duplicate" }))
    },
    "v3",
  ],
]

test.each(leaving)("unsaved changes are asked about before %s", async (_, leave, next) => {
  const { adapter, store, user } = await setup("view=v1&layout=board&q=bug")
  await leave(user)
  await answer(user, "Cancel")
  expect(adapter.read().get("view")).toBe("v1")
  expect(adapter.read().get("q")).toBe("bug")
  expect(await store.list()).toHaveLength(2)
  await leave(user)
  await answer(user, "Don't save")
  await waitFor(() => expect(adapter.read().get("view")).toBe(next))
  expect((await store.list())[0]?.params).toBe("layout=board")
})

test("saving from the question stores the changes, then moves on", async () => {
  const { adapter, store, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(screen.getByRole("tab", { name: "Plan" }))
  await answer(user, "Save")
  await waitFor(() => expect(adapter.read().get("view")).toBe("v2"))
  expect((await store.list())[0]?.params).toContain("q=bug")
})

test("a view without changes is left without a question", async () => {
  const { adapter, user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("tab", { name: "Plan" }))
  expect(screen.queryByRole("alertdialog") === null).toBe(true)
  expect(adapter.read().get("view")).toBe("v2")
})

test("the filter line saves or discards the unsaved changes of the open view", async () => {
  const { adapter, store, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(await screen.findByRole("button", { name: "Discard" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Discard changes" }))
  await waitFor(() => expect(adapter.read().get("q")).toBeNull())
  await waitFor(() => expect(screen.queryByRole("button", { name: "Discard" }) === null).toBe(true))

  await user.click(screen.getByRole("combobox", { name: "Search and filter" }))
  await user.keyboard("login")
  await user.keyboard("{Escape}")
  await user.click(await screen.findByRole("button", { name: "Save" }))
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=login"))
})

test("Save options saves the changes as a new view", async () => {
  const { store, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(await screen.findByRole("button", { name: "Save options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Save as new view" }))
  await waitFor(async () => expect((await store.list()).length).toBe(3))
})

const viewMenu = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("menuitem", { name }))
}

test("the View menu renames the open view, Enter keeping the name", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await viewMenu(user, "Rename view")
  const name = screen.getByRole("textbox", { name: "Rename" })
  expect(document.activeElement === name).toBe(true)
  await user.clear(name)
  await user.keyboard("Sprint{Enter}")
  await waitFor(async () => expect((await store.list())[0]?.name).toBe("Sprint"))
})

test("the View menu duplicates, saves and deletes the open view", async () => {
  const { store, user } = await setup("view=v1&layout=board&q=bug")
  await viewMenu(user, "Save changes")
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=bug"))
  await viewMenu(user, "Duplicate view")
  await waitFor(async () => expect((await store.list()).length).toBe(3))
  await viewMenu(user, "Delete view")
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  await waitFor(async () => expect((await store.list()).length).toBe(2))
})

test("without a saved view open, the View menu only sets the display", async () => {
  const { user } = await setup("layout=chart")
  await user.click(screen.getByRole("button", { name: "View" }))
  await screen.findByRole("menu")
  expect(screen.queryByRole("menuitem", { name: "Rename view" }) === null).toBe(true)
})
