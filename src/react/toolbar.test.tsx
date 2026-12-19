import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { Toolbar } from "./toolbar.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
}
const items = [{ id: 1, title: "Login", status: "todo" }]

function setup(search = "") {
  const adapter = createMemoryUrlAdapter(search)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <Toolbar />
    </Harness>,
  )
  return { adapter, user }
}

test("choosing a layout puts it in the URL", async () => {
  const { adapter, user } = setup()
  await user.click(screen.getByRole("radio", { name: "Board" }))
  expect(adapter.read().get("layout")).toBe("board")
})

test("the search is submitted with Enter and can be cleared", async () => {
  const { adapter, user } = setup()
  await user.type(screen.getByRole("textbox", { name: "Search and filter" }), "bug{Enter}")
  expect(adapter.read().get("q")).toBe("bug")
  await user.click(screen.getByRole("button", { name: "Clear all" }))
  expect(adapter.read().get("q")).toBeNull()
})

test("the sort and group selects write their field to the URL, and clearing removes it", async () => {
  const { adapter, user } = setup()
  await user.click(screen.getByRole("combobox", { name: "Sort by" }))
  await user.click(await screen.findByRole("option", { name: "Title" }))
  expect(adapter.read().get("sort")).toBe("title:asc")
  await user.click(screen.getByRole("combobox", { name: "Sort by" }))
  await user.click(await screen.findByRole("option", { name: "Title" }))
  await user.click(screen.getByRole("combobox", { name: "Group by" }))
  await user.click(await screen.findByRole("option", { name: /status/i }))
  expect(adapter.read().get("group")).toBe("status")
  await user.click(screen.getByRole("button", { name: /Clear Group by/ }))
  expect(adapter.read().get("group")).toBeNull()
})
