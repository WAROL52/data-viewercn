import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryViewStore } from "../model/store.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { ViewTabs } from "./view-tabs.tsx"

const fields = { title: field.text({ label: "Title" }) }
const items = [{ id: 1, title: "Login" }]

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

test("a modified view says so, and Save view stores the current state", async () => {
  const { store, user } = await setup("view=v1&layout=board&q=bug")
  expect(screen.getByRole("tab", { name: /Board/ }).textContent).toContain("modified")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Save view" }))
  await waitFor(async () => expect((await store.list())[0]?.params).toContain("q=bug"))
})

test("discard goes back to the saved state", async () => {
  const { adapter, user } = await setup("view=v1&layout=board&q=bug")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Discard changes" }))
  expect(adapter.read().get("q")).toBeNull()
})

test("a new view saves the current state and becomes the current one", async () => {
  const { adapter, store, user } = await setup("layout=chart")
  await user.click(screen.getByRole("button", { name: "New view" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(3))
  expect(adapter.read().get("view")).toBeTruthy()
})

test("rename, duplicate and set default go through the store", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await user.clear(name)
  await user.type(name, "Kanban{Enter}")
  await screen.findByRole("tab", { name: /Kanban/ })
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Duplicate" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(3))
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Set as default" }))
  await waitFor(async () => expect((await store.getDefault())?.id).toBe("v1"))
})

test("renaming to nothing keeps the name", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await user.clear(name)
  await user.type(name, "{Enter}")
  expect((await store.list())[0]?.name).toBe("Board")
})

test("deleting asks first, and only a yes deletes", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(await store.list()).toHaveLength(2)
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const again = await screen.findByRole("alertdialog")
  await user.click(within(again).getByRole("button", { name: "Delete" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
})

test("without a current view there is no options menu", async () => {
  await setup()
  expect(screen.queryByRole("button", { name: "View options" })).toBeNull()
})

test("Rename puts the focus in the name field", async () => {
  const { user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  const name = screen.getByRole("textbox", { name: "Rename" })
  await waitFor(() => expect(document.activeElement === name).toBe(true))
})

test("deleting the view being renamed closes the form", async () => {
  const { store, user } = await setup("view=v1&layout=board")
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Rename" }))
  await user.click(screen.getByRole("button", { name: "View options" }))
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  await waitFor(async () => expect(await store.list()).toHaveLength(1))
  await waitFor(() => expect(screen.queryByRole("textbox", { name: "Rename" }) === null).toBe(true))
})
