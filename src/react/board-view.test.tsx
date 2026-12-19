import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { BoardView } from "./board.tsx"
import { Harness } from "./harness.tsx"
import { Toolbar } from "./toolbar.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do", color: "#d97706" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
  size: field.number({ label: "Size" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", team: "a", points: 3, size: 8 },
  { id: 2, title: "Cart", status: "todo", team: "b", points: 5, size: 9 },
  { id: 3, title: "Pay", status: "done", team: "a", points: null, size: null },
]

function setup(query = "", children = <BoardView />) {
  const adapter = createMemoryUrlAdapter(query)
  const user = userEvent.setup()
  const archived: unknown[] = []
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={adapter}
      onItemChange={() => {}}
      itemActions={(item) => (
        <DropdownMenuItem onSelect={() => archived.push(item.id)}>Archive</DropdownMenuItem>
      )}
    >
      {children}
    </Harness>,
  )
  const param = (key: string) => adapter.read().get(key)
  return { user, param, archived }
}
const header = (name: string) => within(screen.getByRole("group", { name: `${name} column` }))

test("a column says how many cards it holds, and their sum when the view sums a field", () => {
  setup("agg=sum:points")
  expect(header("To do").getByText("2")).toBeTruthy()
  expect(header("To do").getByText("Points: 8")).toBeTruthy()
})

test("a column limit is set from its menu, and shows when the column is over it", async () => {
  const { user, param } = setup()
  await user.click(screen.getByRole("button", { name: "To do column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Set column limit" }))
  await user.type(await screen.findByRole("spinbutton", { name: "Column limit" }), "1")
  await user.click(screen.getByRole("button", { name: "Save" }))
  expect(param("limits")).toBe("todo:1")
  expect(header("To do").getByText("2 / 1")).toBeTruthy()
  expect(header("To do").getByText("Over the limit of 1")).toBeTruthy()
  // Emptying the field removes the limit.
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
  await user.click(screen.getByRole("button", { name: "To do column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Set column limit" }))
  await user.clear(await screen.findByRole("spinbutton", { name: "Column limit" }))
  await user.click(screen.getByRole("button", { name: "Save" }))
  expect(param("limits")).toBeNull()
})

test("a column is hidden from its menu and shown again from the add button", async () => {
  const { user, param } = setup()
  await user.click(screen.getByRole("button", { name: "To do column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Hide from view" }))
  expect(param("hidden")).toBe("todo")
  expect(screen.queryByRole("listbox", { name: "To do" }) === null).toBe(true)
  await user.click(screen.getByRole("button", { name: "Add a new column to the board" }))
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "To do" }))
  expect(param("hidden")).toBeNull()
  expect(screen.getByRole("listbox", { name: "To do" })).toBeTruthy()
})

test("a card shows two fields at first, then the ones chosen in the View menu", async () => {
  const { user, param } = setup(
    "layout=board",
    <>
      <Toolbar />
      <BoardView />
    </>,
  )
  const card = () => screen.getByRole("option", { name: "Login" }).textContent
  expect(card()).toContain("a")
  expect(card()).not.toContain("8")
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("menuitem", { name: /Fields/ }))
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "Size" }))
  expect(param("card")).toBe("team,points,size")
  expect(card()).toContain("8")
  // The columns of the table are chosen apart.
  expect(param("fields")).toBeNull()
})

test("a card has the menu of its item, by its button or Shift+F10", async () => {
  const { user, archived, param } = setup()
  await user.click(screen.getByRole("button", { name: "Actions for item 1" }))
  expect(param("item")).toBeNull()
  await user.click(await screen.findByRole("menuitem", { name: "Archive" }))
  expect(archived).toEqual([1])
  screen.getByRole("option", { name: "Cart" }).focus()
  await user.keyboard("{Shift>}{F10}{/Shift}")
  await user.click(await screen.findByRole("menuitem", { name: "Archive" }))
  expect(archived).toEqual([1, 2])
})

test("a lane folds, keeping its name and count", async () => {
  const { user, param } = setup("group=team")
  await user.click(screen.getByRole("button", { name: /^a/ }))
  expect(param("closed")).toBe("a")
  expect(screen.queryByRole("option", { name: "Login" }) === null).toBe(true)
  expect(screen.getByRole("option", { name: "Cart" })).toBeTruthy()
  await user.click(screen.getByRole("button", { name: /^a/ }))
  expect(param("closed")).toBeNull()
})

test("the limit dialog closes with Escape, keeping the limit, and a select field has its color", async () => {
  const { user, param } = setup("limits=todo:4&card=status,team&columns=team")
  await user.click(screen.getByRole("button", { name: "a column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Set column limit" }))
  await screen.findByRole("dialog")
  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
  expect(param("limits")).toBe("todo:4")
  const chip = within(screen.getByRole("option", { name: "Login" })).getByText("To do")
  expect(chip.style.getPropertyValue("--dv-color")).toBe("#d97706")
})

test("a second column is hidden along with the first, from its menu or the add button", async () => {
  const { user, param } = setup("hidden=done&columns=team")
  await user.click(screen.getByRole("button", { name: "a column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Hide from view" }))
  expect(param("hidden")).toBe("done,a")
  await user.click(screen.getByRole("button", { name: "Add a new column to the board" }))
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "b" }))
  expect(param("hidden")).toBe("done,a,b")
})

test("a lane is headed as a group of the table: its color, counts, sum and breakdown", () => {
  setup("group=status&agg=sum:points&columns=team")
  const head = screen.getByRole("button", { name: /^To do/ })
  expect(head.textContent).toContain("2 items")
  expect(head.textContent).toContain("Sum: 8")
  expect(head.textContent).toContain("teama 1b 1")
  const color = head.querySelector<HTMLElement>("[data-type=select]")
  expect(color?.style.getPropertyValue("--dv-color")).toBe("#d97706")
})

const columnNames = () =>
  screen.getAllByRole("group", { name: / column$/ }).map((g) => g.getAttribute("aria-label"))

test("a column moves from its menu, past the hidden ones", async () => {
  const { user, param } = setup("columns=team&hidden=b")
  expect(columnNames()).toEqual(["a column", "No value column"].slice(0, 1))
  await user.click(screen.getByRole("button", { name: "Add a new column to the board" }))
  await user.click(await screen.findByRole("menuitemcheckbox", { name: "b" }))
  await user.keyboard("{Escape}")
  await user.click(screen.getByRole("button", { name: "b column options" }))
  await user.click(await screen.findByRole("menuitem", { name: "Move left" }))
  expect(param("order")).toBe("b,a")
  expect(columnNames()).toEqual(["b column", "a column"])
  expect(screen.getAllByRole("listbox").map((l) => l.getAttribute("aria-label"))).toEqual([
    "b",
    "a",
  ])
})

test("a column is carried with the keyboard, the hidden ones keeping their place", async () => {
  const { user, param } = setup("columns=points&hidden=5")
  expect(columnNames()).toEqual(["3 column", "No value column"])
  screen.getByRole("group", { name: "3 column" }).focus()
  await user.keyboard(" {ArrowRight} ")
  expect(columnNames()).toEqual(["No value column", "3 column"])
  expect(param("order")).toBe("%,5,3")
})
