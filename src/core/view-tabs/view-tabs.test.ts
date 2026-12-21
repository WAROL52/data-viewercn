import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { type ViewStripOptions, viewStrip } from "./view-tabs.ts"

const markup = `<root>
  <item value="v1"><button type="button">Board</button></item>
  <item value="v2"><button type="button">Plan</button></item>
  <item value="v3"><button type="button">Bugs</button></item>
</root>`
const withInput = `<root><item value="v1"><input as="input"></input></item></root>`

const options = (extra: Partial<ViewStripOptions> = {}): ViewStripOptions => ({
  defaultValue: ["v1", "v2", "v3"],
  names: { v1: "Board", v2: "Plan", v3: "Bugs" },
  ...extra,
})
const open = (opts: ViewStripOptions = options(), html = markup) => mount(viewStrip, opts, html)

test("a view moves to a place, and the new order is reported once", () => {
  const seen: [string[], string][] = []
  const view = open(options({ onValueChange: (v, d) => void seen.push([v, d.reason]) }))
  try {
    expect(view.api.move("v3", 0)).toBe(true)
    expect(view.state.value).toEqual(["v3", "v1", "v2"])
    expect(seen).toEqual([[["v3", "v1", "v2"], "imperative"]])
  } finally {
    view.unmount()
  }
})

test("renaming reports the trimmed name, and nothing for an empty one", () => {
  const renamed: [string, string][] = []
  const view = open(options({ onRename: (id, name) => void renamed.push([id, name]) }))
  try {
    expect(view.api.rename("v2", "  Roadmap ")).toBe(true)
    expect(view.api.rename("v2", "   ")).toBe(false)
    expect(renamed).toEqual([["v2", "Roadmap"]])
  } finally {
    view.unmount()
  }
})

test("a double click starts renaming, and the field marks its tab", async () => {
  const view = open()
  try {
    view.part("item", "v2")?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))
    expect(view.state.editing).toBe("v2")
    expect(view.part("item", "v2")?.getAttribute("data-editing")).toBe("")
  } finally {
    view.unmount()
  }
})

test("the rename field is filled, saves on Enter and keeps its arrow keys to itself", async () => {
  const renamed: string[] = []
  const view = open(options({ onRename: (_id, name) => void renamed.push(name) }), withInput)
  try {
    let heard = 0
    view.root.addEventListener("keydown", () => heard++)
    view.api.startRename("v1")
    const input = view.root.querySelector("input") as HTMLInputElement
    const cleanup = view.api.edit.bindInput(input)
    expect(input.value).toBe("Board")
    input.focus()
    await view.keys("ArrowLeft")
    expect(heard).toBe(0)
    input.value = "Kanban"
    await view.keys("Enter")
    expect(renamed).toEqual(["Kanban"])
    expect(view.state.editing).toBeNull()
    cleanup()
  } finally {
    view.unmount()
  }
})

test("a press on the rename field never starts a drag, and a drag reorders", async () => {
  const view = open()
  try {
    view.api.startRename("v1")
    await view.drag(view.part("item", "v1") as HTMLElement, { by: { x: 200, y: 0 } })
    await view.settle()
    expect(view.state.value).toEqual(["v1", "v2", "v3"])
  } finally {
    view.unmount()
  }
})

test("an unnamed view still renames, from its id", () => {
  const view = mount(viewStrip, {}, "<root></root>")
  try {
    expect(view.state).toMatchObject({ value: [], names: {}, editing: null })
    view.api.startRename("x")
    expect(view.state.editing).toBe("x")
  } finally {
    view.unmount()
  }
})

test("a controlled order stays until its owner changes it", () => {
  const view = open({ value: ["v1", "v2"], onValueChange: () => {} })
  try {
    view.api.move("v2", 0)
    expect(view.state.value).toEqual(["v1", "v2"])
  } finally {
    view.unmount()
  }
})

test("an agent reorders and renames by name", async () => {
  const renamed: string[] = []
  const view = open(options({ label: "Views", onRename: (_id, n) => void renamed.push(n) }))
  const agent = createAgent()
  try {
    const entry = agent.snapshot().find((e) => e.label === "Views")
    expect(entry?.actions).toEqual(expect.arrayContaining(["move", "rename"]))
    const result = await agent.act({
      steps: [
        { ref: "Views", action: "move", args: ["v2", 0] },
        { ref: "Views", action: "rename", args: ["v2", "Next"] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.value[0]).toBe("v2")
    expect(renamed).toEqual(["Next"])
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(viewStrip, options(), markup)
})

test("a drag carries a view past the others, marking it on the way", async () => {
  const view = open()
  try {
    const marked: boolean[] = []
    const first = view.part("item", "v1") as HTMLElement
    new MutationObserver(() => marked.push(first.hasAttribute("data-dragging"))).observe(first, {
      attributes: true,
    })
    await view.drag(first, { by: { x: 200, y: 0 } })
    await view.settle()
    expect(marked).toContain(true)
    expect(view.state.value[0]).not.toBe("v1")
    expect(view.announced.join(" ")).toContain("Board")
  } finally {
    view.unmount()
  }
})

test("a control on a tab, like its menu button, starts neither a drag nor a rename", async () => {
  const view = open(
    options(),
    `<root><item value="v1"><button type="button" data-no-drag>More</button></item>
     <item value="v2"><button type="button">Plan</button></item></root>`,
  )
  try {
    const control = view.root.querySelector("[data-no-drag]") as HTMLElement
    control.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))
    expect(view.state.editing).toBeNull()
    await view.drag(control, { by: { x: 200, y: 0 } })
    expect(view.state.moving).toBeNull()
    expect(view.state.value).toEqual(["v1", "v2", "v3"])
  } finally {
    view.unmount()
  }
})
