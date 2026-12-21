import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { BoardView } from "./board.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do", color: "#d97706" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", team: "a", points: 3 },
  { id: 2, title: "Cart", status: "done", team: "b", points: 5 },
  { id: 3, title: "Idea", status: null, team: "a", points: null },
]
const SEP = "\u001f"

test("cards sit in named columns, with their other values", () => {
  render(
    <Harness fields={fields} items={items}>
      <BoardView />
    </Harness>,
  )
  expect(screen.getByRole("listbox", { name: "To do" })).toBeTruthy()
  expect(screen.getByRole("option", { name: "Login" })).toBeTruthy()
  expect(screen.getByRole("listbox", { name: "No value" })).toBeTruthy()
})

test("with a group the board has lanes, and moving a card patches its column and lane", async () => {
  const saved: unknown[] = []
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("group=team")}
      onItemChange={(item, patch) => void saved.push([item.id, patch])}
    >
      <BoardView />
    </Harness>,
  )
  expect(screen.getByRole("heading", { name: /^a/ })).toBeTruthy()
  const agent = createAgent()
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Board", action: "move", args: ["1", `b${SEP}done`, 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(saved).toEqual([[1, { status: "done", team: "b" }]])
})

test("a card with no value in its lane's field is reachable, and a lane without a value is named", () => {
  render(
    <Harness
      fields={fields}
      items={[{ id: 4, title: "Loose", status: "todo", team: null }]}
      adapter={createMemoryUrlAdapter("group=team")}
    >
      <BoardView />
    </Harness>,
  )
  expect(screen.getByRole("heading", { name: /^No value/ })).toBeTruthy()
})

test("pressing a card opens its item", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <BoardView />
    </Harness>,
  )
  await user.click(screen.getByRole("option", { name: "Cart" }))
  expect(adapter.read().get("item")).toBe("2")
})

test("a viewer without onItemChange cannot move cards", async () => {
  render(
    <Harness fields={fields} items={items}>
      <BoardView />
    </Harness>,
  )
  const agent = createAgent()
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Board", action: "move", args: ["1", `${SEP}done`, 0] }],
    })
    expect(result.ok).toBe(false)
  })
})

test("a board of items with no select field has a single column", () => {
  render(
    <Harness fields={{ title: field.text() }} items={[{ id: 1, title: "Only" }]}>
      <BoardView />
    </Harness>,
  )
  expect(screen.getByRole("option", { name: "Only" })).toBeTruthy()
})
