import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { TableView } from "./table.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", points: 3 },
  { id: 2, title: "Cart", points: 5 },
]

function setup() {
  const adapter = createMemoryUrlAdapter()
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
      <TableView />
    </Harness>,
  )
  const opened = () => adapter.read().get("item")
  return { user, opened, archived }
}

test("a click on a title opens the item", async () => {
  const { user, opened } = setup()
  await user.click(screen.getByRole("button", { name: "Cart" }))
  expect(opened()).toBe("2")
})

test("Enter on a title opens the item, and typing still renames it", async () => {
  const { user, opened } = setup()
  await user.click(screen.getByRole("gridcell", { name: "Login" }))
  await user.keyboard("x")
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("x")
  await user.keyboard("{Escape}{Enter}")
  expect(opened()).toBe("1")
})

test("each row has a menu with the actions the app gives it", async () => {
  const { user, archived, opened } = setup()
  await user.click(screen.getByRole("button", { name: "Actions for item 2" }))
  await user.click(await screen.findByRole("menuitem", { name: "Archive" }))
  expect(archived).toEqual([2])
  await user.click(screen.getByRole("button", { name: "Actions for item 1" }))
  await user.click(await screen.findByRole("menuitem", { name: "Open details" }))
  expect(opened()).toBe("1")
})

test("Enter on the last cell opens its menu, and Escape comes back to it", async () => {
  const { user } = setup()
  await user.click(screen.getByRole("gridcell", { name: "Login" }))
  await user.keyboard("{End}{Enter}")
  expect(await screen.findByRole("menuitem", { name: "Archive" })).toBeTruthy()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(document.activeElement?.getAttribute("data-slot")).toBe("table-cell"))
  await user.keyboard("{Home}")
  expect(document.activeElement?.textContent).toBe("Login")
})

test("after its menu closes, the arrows still move from the row's button", async () => {
  const { user } = setup()
  await user.click(screen.getByRole("button", { name: "Actions for item 1" }))
  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("menu") === null).toBe(true))
  await user.keyboard("{ArrowLeft}")
  expect(document.activeElement?.getAttribute("data-slot")).toBe("table-cell")
})
