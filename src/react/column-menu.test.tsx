import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { TableView } from "./table.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }], {
    label: "Status",
  }),
  owner: field.text({ label: "Owner" }),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", owner: "ana", points: 3 },
  { id: 2, title: "Cart", status: "done", owner: "", points: 5 },
]

function setup(search = "") {
  const adapter = createMemoryUrlAdapter(search)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  const open = async (column: string) => {
    await user.click(screen.getByRole("button", { name: `${column} column options` }))
    await screen.findByRole("menu")
  }
  const choose = async (column: string, item: RegExp | string) => {
    await open(column)
    await user.click(screen.getByRole("menuitem", { name: item }))
  }
  const param = (key: string) => adapter.read().get(key)
  return { user, open, choose, param }
}
const disabled = () =>
  screen
    .getAllByRole("menuitem")
    .filter((i) => i.getAttribute("aria-disabled") === "true")
    .map((i) => i.textContent)

test("a column sorts both ways, and the sorted one says so and stops", async () => {
  const { open, choose, param, user } = setup()
  await choose("Points", "Sort descending")
  expect(param("sort")).toBe("points:desc")
  await choose("Points", "Sorted descending, remove")
  expect(param("sort")).toBeNull()
  await choose("Points", "Sort ascending")
  expect(param("sort")).toBe("points:asc")
  await open("Points")
  expect(screen.getByRole("menuitem", { name: "Sorted ascending, remove" })).toBeTruthy()
  await user.keyboard("{Escape}")
})

test("a column groups and slices the view, and stops", async () => {
  const { choose, param } = setup()
  await choose("Status", "Group by values")
  expect(param("group")).toBe("status")
  await choose("Status", "Grouped by field, remove")
  expect(param("group")).toBeNull()
  await choose("Status", "Slice by values")
  expect(param("slice")).toBe("status")
  await choose("Status", "Sliced by field, remove")
  expect(param("slice")).toBeNull()
})

test("Filter by values ticks the values of the column into the filter", async () => {
  const { user, choose, param } = setup("q=login")
  await choose("Status", /Filter by values/)
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "To do" }))
  expect(param("q")).toBe('login status:"To do"')
  await user.click(screen.getByRole("menuitemcheckbox", { name: "done" }))
  expect(param("q")).toBe('login status:"To do",done')
  await user.click(screen.getByRole("menuitemcheckbox", { name: "To do" }))
  expect(param("q")).toBe("login status:done")
})

test("a text column offers the values its items hold", async () => {
  const { user, choose, param } = setup()
  await choose("Owner", /Filter by values/)
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "ana" }))
  expect(param("q")).toBe("owner:ana")
})

test("a column moves and hides", async () => {
  const { choose, param } = setup()
  await choose("Points", "Move left")
  expect(param("fields")).toBe("title,status,points,owner")
  await choose("Points", "Move to start")
  expect(param("fields")).toBe("title,points,status,owner")
  await choose("Points", "Move right")
  expect(param("fields")).toBe("title,status,points,owner")
  // Back to the order of the fields, which the URL leaves out.
  await choose("Points", "Move to end")
  expect(param("fields")).toBeNull()
  await choose("Owner", "Hide field")
  expect(param("fields")).toBe("title,status,points")
  await waitFor(() =>
    expect(screen.queryByRole("columnheader", { name: "Sort by Owner" }) === null).toBe(true),
  )
})

test("the title is neither grouped, sliced, hidden nor moved", async () => {
  const { open } = setup()
  await open("Title")
  expect(disabled()).toEqual([
    "Group by values",
    "Slice by values",
    "Hide field",
    "Move left",
    "Move right",
    "Move to start",
    "Move to end",
  ])
})

test("Alt+ArrowDown on a header opens its menu from the keyboard", async () => {
  const { user, param } = setup()
  const header = screen.getByRole("columnheader", { name: "Sort by Status" })
  header.focus()
  await user.keyboard("{Alt>}{ArrowDown}{/Alt}")
  const menu = await screen.findByRole("menu")
  expect(within(menu).getByRole("menuitem", { name: "Sort ascending" })).toBeTruthy()
  expect(param("sort")).toBeNull()
  // Only the button of that column says its menu is open.
  const expanded = [...document.querySelectorAll("[data-header-menu][aria-expanded=true]")]
  expect(expanded.map((button) => button.getAttribute("aria-label"))).toEqual([
    "Status column options",
  ])
  await user.keyboard("{Escape}")
  await waitFor(() => expect(document.activeElement === header).toBe(true))
})

test("a header shows that it sorts, groups or slices", () => {
  setup("sort=status%3Aasc&group=status&slice=status")
  const header = screen.getByRole("columnheader", { name: "Sort by Status" })
  expect(header.querySelectorAll("[data-slot=dv-column-state] svg").length).toBe(3)
})
