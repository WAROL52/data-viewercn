import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { cellId, parseCellId, type TableOptions, table } from "./table.ts"

const a = cellId("1", "title")
const b = cellId("1", "points")
const c = cellId("2", "title")
const d = cellId("2", "points")
const markup = `<root>
  <row value="h"><header value="title" row="0" col="0">Title</header><header value="points" row="0" col="1">Points</header></row>
  <row value="1"><cell value="${a}" row="1" col="0">A</cell><cell value="${b}" row="1" col="1">3</cell></row>
  <row value="2"><cell value="${c}" row="2" col="0">B</cell><cell value="${d}" row="2" col="1">5</cell></row>
  <input as="input" aria-label="Edit"></input>
  <error>Nope</error>
</root>`
const texts: Record<string, string> = { [a]: "A", [b]: "3", [c]: "B", [d]: "5" }
const options = (extra: Partial<TableOptions> = {}): TableOptions => ({
  rows: 2,
  cols: 2,
  label: "Items",
  read: (id) => texts[id] ?? "",
  ...extra,
})
const open = (opts: TableOptions = options()) => mount(table, opts, markup)

test("cell ids join a row and a column and split back, including a column with a dot", () => {
  expect(parseCellId(cellId("1", "due.date"))).toEqual({ row: "1", column: "due.date" })
  expect(parseCellId(cellId("", ""))).toEqual({ row: "", column: "" })
})

test("it is a named grid that knows its size, with one Tab stop", () => {
  const view = open()
  try {
    expect(view.root.getAttribute("role")).toBe("grid")
    expect(view.root.getAttribute("aria-label")).toBe("Items")
    expect(view.root.getAttribute("aria-rowcount")).toBe("3")
    expect(view.root.getAttribute("aria-colcount")).toBe("2")
    const stops = view.root.querySelectorAll('[tabindex="0"]')
    expect(stops).toHaveLength(1)
    expect(view.part("header", "title")?.getAttribute("role")).toBe("columnheader")
    expect(view.part("cell", a)?.getAttribute("role")).toBe("gridcell")
    expect(view.part("row", "1")?.getAttribute("role")).toBe("row")
  } finally {
    view.unmount()
  }
})

test("arrow keys move through the header and the cells", async () => {
  const view = open()
  try {
    await view.keys("Tab", "ArrowRight", "ArrowDown")
    expect(view.state.active).toEqual({ row: 1, col: 1 })
    await view.keys("ArrowLeft", "ArrowDown")
    expect(view.state.active).toEqual({ row: 2, col: 0 })
  } finally {
    view.unmount()
  }
})

test("Enter and Space on a header sort by its column, and so does a click", async () => {
  const sorted: string[] = []
  const view = open(options({ onSort: (column) => void sorted.push(column) }))
  try {
    await view.keys("Tab", "Enter", "ArrowRight", "Space")
    await view.click(view.part("header", "points") as HTMLElement)
    expect(sorted).toEqual(["title", "points", "points"])
  } finally {
    view.unmount()
  }
})

test("typing in a cell starts editing, Enter saves, and the grid keeps its place", async () => {
  const edits: unknown[] = []
  const view = open(options({ onCellEdit: (edit) => void edits.push(edit) }))
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    expect(view.state.editing).toBe(a)
    await view.type("Hello")
    await view.keys("Enter")
    expect(edits).toEqual([{ row: "1", column: "title", text: "Hello" }])
    expect(view.state.editing).toBeNull()
  } finally {
    view.unmount()
  }
})

test("Escape puts the cell back, and text that didn't change saves nothing", async () => {
  const edits: unknown[] = []
  const view = open(options({ onCellEdit: (edit) => void edits.push(edit) }))
  try {
    await view.keys("Tab", "ArrowDown", "F2", "Escape")
    expect(view.state.editing).toBeNull()
    await view.keys("Enter", "Enter")
    expect(edits).toEqual([])
  } finally {
    view.unmount()
  }
})

test("a refused edit stays open and shows the message", async () => {
  const view = open(options({ onCellEdit: () => "Enter a number." }))
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    await view.type("x")
    await view.keys("Enter")
    expect(view.state.editing).toBe(a)
    expect(view.state.error).toBe("Enter a number.")
  } finally {
    view.unmount()
  }
})

test("a read-only cell opens its item instead of editing", async () => {
  const opened: string[] = []
  const view = open(options({ readOnly: () => true, onOpen: (row) => void opened.push(row) }))
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    expect(view.state.editing).toBeNull()
    expect(opened).toEqual(["1"])
  } finally {
    view.unmount()
  }
})

test("a double click starts editing, and a click moves the active cell", async () => {
  const view = open()
  try {
    await view.click(view.part("cell", d) as HTMLElement)
    expect(view.state.active).toEqual({ row: 2, col: 1 })
    view.part("cell", d)?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))
    expect(view.state.editing).toBe(d)
  } finally {
    view.unmount()
  }
})

test("options default to an empty table without callbacks", async () => {
  const empty = mount(table, {}, markup)
  expect(empty.state).toMatchObject({ rows: 0, cols: 0, editing: null })
  empty.unmount()
  const view = mount(table, { rows: 2, cols: 2 }, markup)
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    await view.type("x")
    await view.keys("Enter")
    expect(view.state.editing).toBeNull()
    view.api.sortBy("title")
    view.api.open("1")
  } finally {
    view.unmount()
  }
})

test("an agent can sort and open a row by name", async () => {
  const sorted: string[] = []
  const opened: string[] = []
  const view = open(
    options({ onSort: (c) => void sorted.push(c), onOpen: (r) => void opened.push(r) }),
  )
  const agent = createAgent()
  try {
    const entry = agent.snapshot().find((e) => e.label === "Items")
    expect(entry?.actions).toEqual(expect.arrayContaining(["sortBy", "open"]))
    const result = await agent.act({
      steps: [
        { ref: "Items", action: "sortBy", args: ["points"] },
        { ref: "Items", action: "open", args: ["2"] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(sorted).toEqual(["points"])
    expect(opened).toEqual(["2"])
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(table, options(), markup)
})

test("leaving the editor saves the text, and a refusal is not shown once the edit ends", async () => {
  const edits: unknown[] = []
  let refuse = true
  const view = open(
    options({
      onCellEdit: (edit) => {
        edits.push(edit)
        return refuse ? "Nope." : undefined
      },
    }),
  )
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    expect(view.part("error")?.isConnected ?? false).toBe(false)
    await view.type("x")
    await view.keys("Enter")
    expect(view.part("error")).not.toBeNull()
    refuse = false
    const input = view.part("input") as HTMLInputElement
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    expect(edits).toHaveLength(2)
    expect(view.state.editing).toBeNull()
    expect(view.part("error")?.isConnected ?? false).toBe(false)
  } finally {
    view.unmount()
  }
})

test("while a cell is edited its own keys are left to the editor", async () => {
  const view = open()
  try {
    await view.keys("Tab", "ArrowDown", "Enter")
    const cell = view.part("cell", a) as HTMLElement
    cell.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
    expect(view.state.active).toEqual({ row: 1, col: 0 })
    expect(view.state.editing).toBe(a)
  } finally {
    view.unmount()
  }
})
