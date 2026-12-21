import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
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
  priority: field.select([{ value: "p1", label: "P1" }], { label: "Priority" }),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", priority: "p1", points: 3 },
  { id: 2, title: "Cart", status: "done", priority: "p1", points: 5 },
  { id: 3, title: "Search", status: "done", points: 2 },
]

function setup(search: string) {
  const adapter = createMemoryUrlAdapter(search)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  const group = (name: RegExp) => screen.getByRole("rowheader", { name })
  const shows = (title: string) => screen.queryByText(title) !== null
  const closed = () => adapter.read().get("closed")
  return { user, group, shows, closed }
}

test("a group closes and opens, and the URL keeps it", async () => {
  const { user, group, shows, closed } = setup("group=status")
  await user.click(group(/^done/))
  expect(closed()).toBe("done")
  expect(shows("Cart")).toBe(false)
  expect(shows("Login")).toBe(true)
  expect(group(/^done/).getAttribute("aria-expanded")).toBe("false")
  await user.click(group(/^done/))
  expect(closed()).toBeNull()
  expect(shows("Cart")).toBe(true)
})

test("Shift closes and opens every group at once", async () => {
  const { user, group, shows } = setup("group=status")
  await user.keyboard("{Shift>}")
  await user.click(group(/^To do/))
  expect(shows("Login")).toBe(false)
  expect(shows("Cart")).toBe(false)
  await user.click(group(/^To do/))
  await user.keyboard("{/Shift}")
  expect(shows("Login")).toBe(true)
  expect(shows("Cart")).toBe(true)
})

test("the menu of the grouped column closes and opens every group", async () => {
  const { user, shows } = setup("group=status")
  const choose = async (name: string) => {
    await user.click(screen.getByRole("button", { name: "Status column options" }))
    await user.click(await screen.findByRole("menuitem", { name }))
  }
  await choose("Collapse all groups")
  expect(shows("Login")).toBe(false)
  await choose("Expand all groups")
  expect(shows("Login")).toBe(true)
})

test("a group says how its items spread over another field, open or closed", async () => {
  const { user, group } = setup("group=status&agg=sum:points")
  const header = group(/^done/)
  expect(header.textContent).toContain("Sum: 7")
  expect(header.querySelector("[data-slot=dv-spread]")?.children.length).toBe(2)
  await user.click(header)
  const legend = group(/^done/).querySelector("[data-slot=dv-legend]")
  expect(legend?.textContent).toBe("PriorityP1 1No value 1")
})

test("changing the grouping opens everything again", async () => {
  const { user, closed } = setup("group=status&closed=done")
  await user.click(screen.getByRole("button", { name: "Priority column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Group by values" }))
  expect(closed()).toBeNull()
})

test("with no other choice field, a group shows no spread", () => {
  render(
    <Harness
      fields={{ title: fields.title, status: fields.status }}
      items={items}
      adapter={createMemoryUrlAdapter("group=status")}
    >
      <TableView />
    </Harness>,
  )
  expect(document.querySelector("[data-slot=dv-spread]") === null).toBe(true)
})

test("closing every group leaves the grid its one Tab stop", async () => {
  const { user, group } = setup("group=status")
  await user.click(screen.getByRole("gridcell", { name: /Search/ }))
  await user.click(screen.getByRole("button", { name: "Status column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Collapse all groups" }))
  expect(group(/^done/)).toBeTruthy()
  expect(screen.getByRole("grid").querySelectorAll('[tabindex="0"]').length).toBe(1)
})

// UI SDK rechecks every part of a grid when one part's props change: a row that moved would cost the
// table squared, and freeze it at a few hundred items. A moved cell is a new one instead.
test("a cell that moves is replaced, not given a new row number", async () => {
  const { user, group } = setup("group=status")
  const cell = () => screen.getByRole("gridcell", { name: /Search/ })
  const before = cell()
  await user.click(group(/^To do/))
  expect(cell() === before).toBe(false)
  const moved = cell()
  await user.click(screen.getByRole("columnheader", { name: "Sort by Points" }))
  expect(cell() === moved).toBe(false)
})

test("an edit that moves its row keeps the keyboard in the grid", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter("sort=points%3Aasc")
  function Editable() {
    const [all, setAll] = useState(items)
    return (
      <Harness
        fields={fields}
        items={all}
        adapter={adapter}
        onItemChange={(item, patch) =>
          setAll((list) => list.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
        }
      >
        <TableView />
      </Harness>
    )
  }
  render(<Editable />)
  const cell = screen.getByRole("gridcell", { name: "2" })
  await user.click(cell)
  await user.keyboard("{Enter}")
  await user.clear(screen.getByRole("textbox"))
  await user.keyboard("9{Enter}")
  await waitFor(() =>
    expect(document.activeElement === screen.getByRole("gridcell", { name: "9" })).toBe(true),
  )
})

test("a row that leaves the table leaves the keyboard at its place", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter("q=points%3A%3C6")
  function Editable() {
    const [all, setAll] = useState(items)
    return (
      <Harness
        fields={fields}
        items={all}
        adapter={adapter}
        onItemChange={(item, patch) =>
          setAll((list) => list.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
        }
      >
        <TableView />
      </Harness>
    )
  }
  render(<Editable />)
  await user.click(screen.getByRole("gridcell", { name: "3" }))
  await user.keyboard("{Enter}")
  await user.clear(screen.getByRole("textbox"))
  await user.keyboard("9{Enter}")
  await waitFor(() =>
    expect(document.activeElement === screen.getByRole("gridcell", { name: "5" })).toBe(true),
  )
})
