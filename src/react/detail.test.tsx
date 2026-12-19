import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { ItemDetail } from "./detail.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  points: field.number({ label: "Points" }),
  locked: field.text({ label: "Locked", editable: false }),
}
const items = [
  { id: 1, title: "Login", points: 3, locked: "x" },
  { id: 2, title: "Cart", points: null, locked: "y" },
]

test("nothing shows until an item is chosen", () => {
  render(
    <Harness fields={fields} items={items}>
      <ItemDetail />
    </Harness>,
  )
  expect(screen.queryByRole("dialog")).toBeNull()
})

test("the open item shows its fields, and previous and next move through the result", async () => {
  const adapter = createMemoryUrlAdapter("item=1")
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ItemDetail />
    </Harness>,
  )
  expect(screen.getByRole("dialog", { name: "Login" })).toBeTruthy()
  expect(screen.getByText("Item 1")).toBeTruthy()
  expect(
    (screen.getByRole("button", { name: "Previous item" }) as HTMLButtonElement).disabled,
  ).toBe(true)
  await user.click(screen.getByRole("button", { name: "Next item" }))
  expect(adapter.read().get("item")).toBe("2")
  expect(screen.getByText("No value")).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Previous item" }))
  expect(adapter.read().get("item")).toBe("1")
})

test("closing the detail removes the item from the URL", async () => {
  const adapter = createMemoryUrlAdapter("item=1")
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ItemDetail />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "Close" }))
  expect(adapter.read().get("item")).toBeNull()
})

test("editable fields save on Enter, show a refusal, and keep what could not be saved", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("item=1")}
      onItemChange={(_item, patch) => {
        saved.push(patch)
        return "points" in patch && patch.points === 99 ? "Too many." : undefined
      }}
    >
      <ItemDetail />
    </Harness>,
  )
  const title = screen.getByRole("textbox", { name: "Edit Title" })
  await user.tripleClick(title)
  await user.keyboard("Sign in{Enter}")
  expect(saved).toEqual([{ title: "Sign in" }])
  const points = screen.getByRole("textbox", { name: "Edit Points" })
  await user.tripleClick(points)
  await user.keyboard("abc{Enter}")
  expect(screen.getByRole("alert").textContent).toBe("Enter a number.")
  await user.tripleClick(points)
  await user.keyboard("99{Enter}")
  expect(screen.getByRole("alert").textContent).toBe("Too many.")
  await user.tripleClick(points)
  await user.keyboard("4")
  await user.tab()
  expect(saved.at(-1)).toEqual({ points: 4 })
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.queryByRole("textbox", { name: "Edit Locked" })).toBeNull()
})

test("leaving a field that did not change saves nothing", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("item=1")}
      onItemChange={(_item, patch) => void saved.push(patch)}
    >
      <ItemDetail />
    </Harness>,
  )
  const title = screen.getByRole("textbox", { name: "Edit Title" })
  title.focus()
  await user.tab()
  expect(saved).toEqual([])
})
