import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { type BoardChangeDetails, type BoardOptions, board } from "./board.ts"

const SEP = "\u001f"
const todo = `${SEP}todo`
const done = `${SEP}done`
const markup = `<root>
  <list value="${todo}"><card value="1">Login</card><card value="2">Cart</card></list>
  <list value="${done}"><card value="3">Pay</card></list>
</root>`
const options = (extra: Partial<BoardOptions> = {}): BoardOptions => ({
  defaultLists: { [todo]: ["1", "2"], [done]: ["3"] },
  labels: { "1": "Login", "2": "Cart", "3": "Pay" },
  listLabels: { [todo]: "To do", [done]: "Done" },
  label: "Board",
  ...extra,
})
const open = (opts: BoardOptions = options()) => mount(board, opts, markup)

test("lists are named listboxes and cards are named options with one tab stop", () => {
  const view = open()
  try {
    const list = view.part("list", todo) as HTMLElement
    expect(list.getAttribute("role")).toBe("listbox")
    expect(list.getAttribute("aria-label")).toBe("To do")
    const cards = [view.part("card", "1"), view.part("card", "2"), view.part("card", "3")]
    expect(cards.map((c) => c?.getAttribute("role"))).toEqual(["option", "option", "option"])
    expect(cards.map((c) => c?.getAttribute("aria-label"))).toEqual(["Login", "Cart", "Pay"])
    expect(cards.filter((c) => c?.getAttribute("tabindex") === "0")).toHaveLength(1)
    expect(view.root.getAttribute("aria-label")).toBe("Board")
  } finally {
    view.unmount()
  }
})

test("a list without a label is named by its key", () => {
  const view = open(options({ listLabels: {} }))
  try {
    expect(view.part("list", done)?.getAttribute("aria-label")).toBe(done)
  } finally {
    view.unmount()
  }
})

test("Space picks a card up, Right carries it to the next list and Space drops it", async () => {
  const seen: BoardChangeDetails[] = []
  const view = open(options({ onListsChange: (_l, d) => void seen.push(d) }))
  try {
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists[done]).toContain("1")
    expect(view.state.lists[todo]).toEqual(["2"])
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({
      key: "1",
      from: todo,
      to: done,
      reason: "move-key",
      source: "keyboard",
    })
    expect(view.announced.join(" ")).toContain("Login")
  } finally {
    view.unmount()
  }
})

test("moving a card inside its own list is not a move: the sort decides the order", async () => {
  const seen: unknown[] = []
  const view = open(options({ onListsChange: () => void seen.push(1) }))
  try {
    await view.keys("Tab", "Space", "ArrowDown", "Space")
    expect(view.state.lists[todo]).toEqual(["1", "2"])
    expect(seen).toHaveLength(0)
  } finally {
    view.unmount()
  }
})

test("a read-only board picks nothing up", async () => {
  const view = open(options({ readOnly: true }))
  try {
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists[todo]).toEqual(["1", "2"])
  } finally {
    view.unmount()
  }
})

test("a controlled board keeps the lists it was given, and a canceled move goes back", async () => {
  const given = { [todo]: ["1", "2"], [done]: ["3"] }
  const view = open({ lists: given, onListsChange: (_l, d) => d.cancel() })
  try {
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists).toEqual(given)
  } finally {
    view.unmount()
  }
})

test("pressing a card opens it", async () => {
  const opened: string[] = []
  const view = open(options({ onOpen: (id) => void opened.push(id) }))
  try {
    await view.click(view.part("card", "2") as HTMLElement)
    expect(opened).toEqual(["2"])
    await view.drag(view.part("card", "1") as HTMLElement, { by: { x: 10, y: 0 } })
  } finally {
    view.unmount()
  }
})

test("the order option sets how Left and Right go through the lists", async () => {
  const view = open(options({ order: [done, todo] }))
  try {
    await view.keys("Tab", "Space", "ArrowLeft", "Space")
    expect(view.state.lists[done]).toContain("1")
  } finally {
    view.unmount()
  }
})

test("a custom message replaces the announcements", async () => {
  const view = open(options({ message: (m) => `custom ${m.type}` }))
  try {
    await view.keys("Tab", "Space")
    expect(view.announced.at(-1)).toBe("custom grab")
  } finally {
    view.unmount()
  }
})

test("options default to no lists", () => {
  const view = mount(board, {}, "<root></root>")
  try {
    expect(view.state).toMatchObject({ lists: {}, labels: {}, listLabels: {}, readOnly: false })
  } finally {
    view.unmount()
  }
})

test("move and open work from code, and an agent can move a card by name", async () => {
  const opened: string[] = []
  const view = open(options({ onOpen: (id) => void opened.push(id) }))
  const agent = createAgent()
  try {
    expect(view.api.move("2", done)).toBe(true)
    view.api.open("3")
    expect(opened).toEqual(["3"])
    const entry = agent.snapshot().find((e) => e.label === "Board")
    expect(entry?.actions).toEqual(expect.arrayContaining(["move", "open"]))
    const result = await agent.act({
      steps: [{ ref: "Board", action: "move", args: ["3", todo, 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.lists[todo]?.[0]).toBe("3")
    expect(view.changes.at(-1)?.source).toBe("agent")
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(board, options(), markup)
})

test("in a right-to-left page Left carries a card to the next list", async () => {
  document.documentElement.dir = "rtl"
  const view = open()
  try {
    await view.keys("Tab", "Space", "ArrowLeft", "Space")
    expect(view.state.lists[done]).toContain("1")
  } finally {
    view.unmount()
    document.documentElement.dir = ""
  }
})

test("Enter opens a card instead of picking it up, and still drops a card picked up with Space", async () => {
  const opened: string[] = []
  const view = open(options({ onOpen: (id) => void opened.push(id) }))
  try {
    await view.keys("Tab", "Enter")
    expect(opened).toEqual(["1"])
    expect(view.state.moving).toBeNull()
    await view.keys("Space", "ArrowRight", "Enter")
    expect(view.state.lists[done]).toContain("1")
    expect(opened).toEqual(["1"])
  } finally {
    view.unmount()
  }
})

test("Shift+F10 and the context menu key ask for a card's menu, and its own button is left alone", async () => {
  const menus: string[] = []
  const opened: string[] = []
  const withButton = markup.replace(">Login<", "><span data-card-menu></span>Login<")
  const view = mount(
    board,
    options({ onMenu: (id) => void menus.push(id), onOpen: (id) => void opened.push(id) }),
    withButton,
  )
  try {
    expect(view.part("card", "1")?.getAttribute("aria-keyshortcuts")).toBe("Shift+F10")
    await view.keys("Tab", "Shift+F10", "ArrowDown", "ContextMenu", "F10")
    expect(menus).toEqual(["1", "2"])
    const button = view.root.querySelector("[data-card-menu]") as HTMLElement
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    button.click()
    expect(opened).toEqual([])
  } finally {
    view.unmount()
  }
})

test("without a menu to show, its keys are left to the page", () => {
  const view = open()
  try {
    const card = view.part("card", "1") as HTMLElement
    const event = new KeyboardEvent("keydown", {
      key: "ContextMenu",
      bubbles: true,
      cancelable: true,
    })
    card.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  } finally {
    view.unmount()
  }
})

const columns = `<root><column value="todo">To do<button data-no-drag></button></column><column value="done">Done</column></root>`

test("a column is carried by its head with Space and the arrows, and its own button is left alone", async () => {
  const seen: [string[], string][] = []
  const view = mount(
    board,
    options({
      defaultColumns: ["todo", "done"],
      columnLabels: { todo: "To do column" },
      onColumnsChange: (value, details) => void seen.push([value, details.reason]),
    }),
    columns,
  )
  try {
    const head = view.part("column", "todo") as HTMLElement
    expect(head.getAttribute("role")).toBe("group")
    expect(head.getAttribute("aria-label")).toBe("To do column")
    expect(view.part("column", "done")?.getAttribute("aria-label")).toBe("done")
    expect(head.getAttribute("tabindex")).toBe("0")
    const space = () => new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })
    const onButton = space()
    head.querySelector("button")?.dispatchEvent(onButton)
    expect(onButton.defaultPrevented).toBe(false)
    head
      .querySelector("button")
      ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    head.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    head.focus()
    await view.keys("Space", "ArrowRight", "Space")
    expect(seen).toEqual([[["done", "todo"], "move-key"]])
  } finally {
    view.unmount()
  }
})

test("an agent places a column, on a controlled board too", () => {
  const seen: string[][] = []
  const view = mount(
    board,
    options({ columns: ["todo", "done"], onColumnsChange: (v) => void seen.push(v) }),
    columns,
  )
  try {
    expect(view.api.moveColumn("done", 0)).toBe(true)
    expect(seen).toEqual([["done", "todo"]])
  } finally {
    view.unmount()
  }
})

test("a column dragged by the pointer says so until it is dropped", () => {
  const view = mount(board, options({ defaultColumns: ["todo", "done"] }), columns)
  try {
    const head = view.part("column", "todo") as HTMLElement
    const at = (type: string, x: number) =>
      new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, clientX: x, clientY: 0 })
    head.dispatchEvent(at("pointerdown", 0))
    document.dispatchEvent(at("pointermove", 40))
    expect(head.getAttribute("data-dragging")).toBe("")
    document.dispatchEvent(at("pointerup", 40))
    expect(head.hasAttribute("data-dragging")).toBe(false)
  } finally {
    view.unmount()
  }
})

test("each change to the column order goes through columnStep, so it can be rendered at once", async () => {
  let steps = 0
  const view = mount(
    board,
    options({
      defaultColumns: ["todo", "done"],
      columnStep: (commit) => {
        steps++
        commit()
      },
    }),
    columns,
  )
  try {
    ;(view.part("column", "todo") as HTMLElement).focus()
    await view.keys("Space", "ArrowRight", "Space")
    expect(view.state.columns).toEqual(["done", "todo"])
    expect(steps).toBeGreaterThan(0)
  } finally {
    view.unmount()
  }
})
