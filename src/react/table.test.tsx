import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { TableView } from "./table.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", points: 3 },
  { id: 2, title: "Cart", status: "done", points: 5 },
]

test("it renders the items as a named grid with sortable headers", () => {
  render(
    <Harness fields={fields} items={items}>
      <TableView />
    </Harness>,
  )
  const grid = screen.getByRole("grid", { name: "Items" })
  expect(within(grid).getAllByRole("columnheader").length).toBeGreaterThan(3)
  expect(within(grid).getByRole("gridcell", { name: /Login/ })).toBeTruthy()
  expect(within(grid).getByText("To do")).toBeTruthy()
})

test("pressing a header sorts and the URL keeps it", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  await user.click(screen.getByRole("columnheader", { name: "Sort by Title" }))
  expect(adapter.read().get("sort")).toBe("title:asc")
  expect(
    screen.getByRole("columnheader", { name: "Sort by Title" }).getAttribute("aria-sort"),
  ).toBe("ascending")
})

test("an agent sorts the table through the viewer", async () => {
  const adapter = createMemoryUrlAdapter()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  const agent = createAgent()
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Issues", action: "sortBy", args: ["points"] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(adapter.read().get("sort")).toBe("points:asc")
})

const grouped = "layout=table&group=status&agg=sum:points"

test("groups show their count and the aggregate, and the first columns can be chosen", () => {
  const adapter = createMemoryUrlAdapter(`${grouped}&fields=title,points`)
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  expect(screen.getByRole("rowheader", { name: /^To do ?1 items ?Sum: 3/ })).toBeTruthy()
  expect(screen.getByRole("rowheader", { name: /^done ?1 items/ })).toBeTruthy()
  expect(screen.queryByRole("columnheader", { name: "Sort by status" })).toBeNull()
})

test("an item without a value shows the placeholder, and a group of those is named too", () => {
  const adapter = createMemoryUrlAdapter("group=status")
  render(
    <Harness fields={fields} items={[{ id: 9, title: "Orphan", status: null }]} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  expect(screen.getAllByText("No value").length).toBeGreaterThan(1)
})

test("editing a cell saves it through onItemChange, and a bad value is refused with a message", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      onItemChange={(item, patch) => void saved.push([item.id, patch])}
    >
      <TableView />
    </Harness>,
  )
  const cell = screen.getByRole("gridcell", { name: /Login/ })
  await user.click(cell)
  await user.keyboard("{Enter}")
  await user.keyboard("Sign in{Enter}")
  expect(saved).toEqual([[1, { title: "Sign in" }]])
  const points = screen.getByRole("gridcell", { name: /3/ })
  await user.click(points)
  await user.keyboard("{Enter}")
  await user.keyboard("abc{Enter}")
  expect(screen.getByRole("alert").textContent).toBe("Enter a number.")
  expect(saved).toHaveLength(1)
})

test("without onItemChange a cell opens its item instead, and its title does too", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  await user.click(screen.getByRole("gridcell", { name: /Login/ }))
  await user.keyboard("{Enter}")
  expect(adapter.read().get("item")).toBe("1")
  await user.click(screen.getByRole("button", { name: "Cart" }))
  expect(adapter.read().get("item")).toBe("2")
})

test("headers announce the sort direction", () => {
  render(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("sort=title:desc")}>
      <TableView />
    </Harness>,
  )
  expect(
    screen.getByRole("columnheader", { name: /Sort by Title/ }).getAttribute("aria-sort"),
  ).toBe("descending")
})

test("the buttons of a row are not tab stops of their own: the grid has one", () => {
  render(
    <Harness fields={fields} items={items}>
      <TableView />
    </Harness>,
  )
  const buttons = screen.getAllByRole("button", { name: /^(Actions for|Login|Cart)/ })
  expect(buttons.map((b) => b.getAttribute("tabindex"))).toEqual(["-1", "-1", "-1", "-1"])
})

test("a refused value shows its message inside the cell being edited", async () => {
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} onItemChange={() => {}}>
      <TableView />
    </Harness>,
  )
  await user.dblClick(screen.getByRole("gridcell", { name: "3" }))
  const input = screen.getByRole("textbox", { name: "Edit Points" })
  await user.clear(input)
  await user.type(input, "abc")
  await user.keyboard("{Enter}")
  const cell = screen.getByRole("textbox", { name: "Edit Points" }).closest('[role="gridcell"]')
  expect(input.isConnected).toBe(true)
  expect(cell === null).toBe(false)
  expect(within(cell as HTMLElement).queryByRole("alert") === null).toBe(false)
})

test("a click inside the editor places the caret and keeps the editor", async () => {
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} onItemChange={() => {}}>
      <TableView />
    </Harness>,
  )
  await user.dblClick(screen.getByRole("gridcell", { name: "3" }))
  const input = screen.getByRole("textbox", { name: "Edit Points" })
  await user.click(input)
  await user.dblClick(input)
  expect(input.isConnected).toBe(true)
})

test("pressing a value filters by it, and pressing it again stops", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "To do" }))
  expect(adapter.read().get("q")).toBe('status:"To do"')
  await user.click(screen.getByRole("button", { name: "To do" }))
  expect(adapter.read().get("q")).toBeNull()
  // Titles and numbers are not filters: a title opens its item.
  await user.click(screen.getByRole("button", { name: "Login" }))
  expect(adapter.read().get("q")).toBeNull()
  expect(screen.queryByRole("button", { name: "3" }) === null).toBe(true)
})

test("the separators of the view are drawn by the table", () => {
  for (const [query, lines] of [
    ["", "rows"],
    ["lines=cells", "cells"],
  ] as const) {
    const view = render(
      <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter(query)}>
        <TableView />
      </Harness>,
    )
    expect(view.container.querySelector("[data-slot=table]")?.getAttribute("data-lines")).toBe(
      lines,
    )
    view.unmount()
  }
})
