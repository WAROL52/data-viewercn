import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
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
  await user.type(screen.getByRole("combobox", { name: "Search and filter" }), "status:todo{Enter}")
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
  const input = screen.getByRole("combobox", { name: "Search and filter" })
  input.scrollLeft = 12
  fireEvent.scroll(input)
  expect(text.style.transform).toBe("translateX(-12px)")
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
  await choose(user, /Group by/, "No grouping")
  await choose(user, /Sort by/, "No sorting")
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

const box = () => screen.getByRole("combobox", { name: "Search and filter" }) as HTMLInputElement
const offered = () => screen.queryAllByRole("option").map((o) => o.getAttribute("aria-label"))

test("the empty field offers the fields and the operators, and filters as you type", async () => {
  const { adapter, user } = setup()
  await user.click(box())
  await screen.findByRole("listbox")
  expect(offered()).toEqual(["Title", "status", "Estimate", "AND", "OR", "Exclude"])
  await user.keyboard("login")
  await waitFor(() => expect(adapter.read().get("q")).toBe("login"))
  expect(offered()).toEqual([])
})

test("choosing a field offers its values, and choosing one writes the filter", async () => {
  const { adapter, user } = setup()
  await user.click(box())
  await user.click(await screen.findByRole("option", { name: "status" }))
  expect(box().value).toBe("status:")
  expect(offered()).toEqual(["No status", "Has status", "Exclude status", "To do", "done"])
  await user.click(screen.getByRole("option", { name: "To do" }))
  expect(box().value).toBe('status:"To do"')
  await waitFor(() => expect(adapter.read().get("q")).toBe('status:"To do"'))
  expect(screen.queryByRole("listbox") === null).toBe(true)
})

test("the list completes the word at the caret, with the keyboard too", async () => {
  const { user } = setup("q=sta+login")
  await user.click(box())
  box().setSelectionRange(3, 3)
  fireEvent.select(box())
  await waitFor(() => expect(offered()).toEqual(["status"]))
  await user.keyboard("{ArrowDown}{Enter}")
  expect(box().value).toBe("status: login")
  expect(box().selectionStart).toBe(7)
})

test("a title is offered with its id, and Escape closes the list", async () => {
  const { user } = setup("q=title%3A")
  await user.click(box())
  const option = await screen.findByRole("option", { name: "Login" })
  expect(option.textContent).toBe("Login#1")
  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("listbox") === null).toBe(true))
})

test("every kind of suggestion is shown, filtered for the user signed in", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter()
  render(
    <Harness
      adapter={adapter}
      me="ana"
      today="2026-03-02"
      fields={{
        title: field.text(),
        owner: field.text(),
        due: field.date(),
        done: field.boolean(),
      }}
      items={[{ id: 1, title: "Login", owner: "ana", due: "2026-03-02", done: true }]}
    >
      <Toolbar />
    </Harness>,
  )
  await user.click(box())
  await screen.findByRole("listbox")
  expect(offered().slice(0, 4)).toEqual(["title", "owner", "due", "done"])
  await user.click(screen.getByRole("option", { name: "owner" }))
  await user.click(screen.getByRole("option", { name: "@me" }))
  await waitFor(() => expect(adapter.read().get("q")).toBe("owner:@me"))
  expect(screen.getByText("1 results")).toBeTruthy()
  await user.clear(box())
  await user.keyboard("OR{Escape}")
  await user.clear(box())
  await user.click(box())
  await user.click(await screen.findByRole("option", { name: "Exclude" }))
  expect(box().value).toBe("-")
})

test("an option of a select is offered with its color", async () => {
  const user = userEvent.setup()
  render(
    <Harness fields={{ state: field.select([{ value: "open", color: "red" }]) }} items={[]}>
      <Toolbar />
    </Harness>,
  )
  await user.click(box())
  await user.click(await screen.findByRole("option", { name: "state" }))
  const option = screen.getByRole("option", { name: "open" })
  expect((option.firstElementChild as HTMLElement).style.background).toBe("red")
})

const openView = async (user: User) => {
  await user.click(screen.getByRole("button", { name: "View" }))
  await screen.findByRole("menu")
}

test("the View menu lays out the layouts side by side and says what each option holds", async () => {
  const { adapter, user } = setup("sort=title%3Adesc")
  await openView(user)
  expect(screen.getAllByRole("menuitemradio").map((i) => i.textContent)).toEqual([
    "Table",
    "Board",
    "Roadmap",
    "Chart",
    "Dashboard",
  ])
  const rows = screen.getAllByRole("menuitem").map((i) => i.textContent)
  expect(rows).toEqual([
    "Fields:Title, status, Estimate",
    "Lines:Rows",
    "Group by:No grouping",
    "Sort by:Title",
    "Field sum:None",
    "Slice by:No slicing",
  ])
  expect(screen.getByRole("menuitem", { name: /Sort by.*descending/ })).toBeTruthy()
  await user.click(screen.getByRole("menuitemradio", { name: "Board" }))
  expect(adapter.read().get("layout")).toBe("board")
})

test("Fields shows and hides columns, the title always staying", async () => {
  const { adapter, user } = setup()
  await openView(user)
  await user.click(screen.getByRole("menuitem", { name: /Fields/ }))
  const title = await screen.findByRole("menuitemcheckbox", { name: "Title" })
  expect(title.getAttribute("aria-disabled")).toBe("true")
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Estimate" }))
  expect(adapter.read().get("fields")).toBe("title,status")
  // The list stays open, to choose several.
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Estimate" }))
  expect(adapter.read().get("fields")).toBeNull()
})

test("Slice by chooses the field of the side panel", async () => {
  const { adapter, user } = setup()
  await choose(user, /Slice by/, "status")
  expect(adapter.read().get("slice")).toBe("status")
  await choose(user, /Slice by/, "No slicing")
  expect(adapter.read().get("slice")).toBeNull()
})

test("Lines chooses the separators of the table", async () => {
  const { adapter, user } = setup()
  await choose(user, /Lines/, "Cells")
  expect(adapter.read().get("lines")).toBe("cells")
})
