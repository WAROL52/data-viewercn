import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { Toolbar } from "./toolbar.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  estimate: field.number({ label: "Estimate" }),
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

type User = ReturnType<typeof userEvent.setup>

/** Opens the "View" menu, one submenu of it, and picks a choice there. */
async function choose(user: User, option: RegExp, choice: string) {
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("menuitem", { name: option }))
  await user.click(await screen.findByRole("menuitemradio", { name: choice }))
  await user.keyboard("{Escape}{Escape}")
}

test("choosing a layout in the View menu puts it in the URL", async () => {
  const { adapter, user } = setup()
  await user.click(screen.getByRole("button", { name: "View" }))
  await user.click(await screen.findByRole("menuitemradio", { name: "Board" }))
  expect(adapter.read().get("layout")).toBe("board")
})

test("the search is submitted with Enter, counts what matches, and can be cleared", async () => {
  const { adapter, user } = setup()
  expect(screen.queryByRole("button", { name: "Clear all" }) === null).toBe(true)
  await user.type(screen.getByRole("textbox", { name: "Search and filter" }), "status:todo{Enter}")
  expect(adapter.read().get("q")).toBe("status:todo")
  expect(screen.getByText("1 results") === null).toBe(false)
  await user.click(screen.getByRole("button", { name: "Clear all" }))
  expect(adapter.read().get("q")).toBeNull()
  expect(screen.queryByText("1 results") === null).toBe(true)
})

test("the value of a filter is set apart, and the colored text follows the field's scroll", () => {
  setup("q=status%3Atodo+login")
  const text = document.querySelector('[data-slot="dv-query-text"]') as HTMLElement
  expect(text.textContent).toBe("status:todo login")
  expect(text.querySelector(".text-primary")?.textContent).toBe("todo")
  const input = screen.getByRole("textbox", { name: "Search and filter" })
  input.scrollLeft = 12
  fireEvent.scroll(input)
  expect((text.firstElementChild as HTMLElement).style.transform).toBe("translateX(-12px)")
})

test("group, sort, direction and sum are chosen in the View menu and removed with None", async () => {
  const { adapter, user } = setup()
  await choose(user, /Group by/, "status")
  expect(adapter.read().get("group")).toBe("status")
  await choose(user, /Sort by/, "Title")
  expect(adapter.read().get("sort")).toBe("title:asc")
  await choose(user, /Sort by/, "descending")
  expect(adapter.read().get("sort")).toBe("title:desc")
  await choose(user, /Field sum/, "Estimate")
  expect(adapter.read().get("agg")).toBe("sum:estimate")
  await choose(user, /Group by/, "None")
  await choose(user, /Sort by/, "None")
  await choose(user, /Field sum/, "None")
  expect(adapter.read().toString()).toBe("")
})

test("the board offers its columns, the roadmap its zoom, the others neither", async () => {
  const board = setup("layout=board")
  await choose(board.user, /Columns/, "status")
  expect(board.adapter.read().get("columns")).toBe("status")
  cleanup()
  const roadmap = setup("layout=roadmap")
  await choose(roadmap.user, /Zoom/, "Quarter")
  expect(roadmap.adapter.read().get("zoom")).toBe("quarter")
  await roadmap.user.click(screen.getByRole("button", { name: "View" }))
  expect(screen.queryByRole("menuitem", { name: /Columns/ }) === null).toBe(true)
})
