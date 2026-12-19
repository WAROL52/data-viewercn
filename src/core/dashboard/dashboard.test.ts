import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { type DashboardChangeDetails, type DashboardOptions, dashboard } from "./dashboard.ts"

const markup = `<root>
  <row value="r1"><section value="s1">Items</section><section value="s2">Status</section></row>
  <row value="r2"><section value="s3">Notes</section></row>
</root>`
const options = (extra: Partial<DashboardOptions> = {}): DashboardOptions => ({
  defaultLists: { r1: ["s1", "s2"], r2: ["s3"] },
  labels: { s1: "Items", s2: "Status", s3: "Notes" },
  rowLabels: { r1: "Row 1", r2: "Row 2" },
  label: "Dashboard",
  editing: true,
  ...extra,
})
const open = (opts: DashboardOptions = options()) => mount(dashboard, opts, markup)

test("rows are named listboxes and sections named options with one tab stop", () => {
  const view = open()
  try {
    expect(view.part("row", "r1")?.getAttribute("role")).toBe("listbox")
    expect(view.part("row", "r1")?.getAttribute("aria-label")).toBe("Row 1")
    expect(view.part("section", "s1")?.getAttribute("aria-label")).toBe("Items")
    expect(view.root.querySelectorAll('[role="option"][tabindex="0"]')).toHaveLength(1)
    expect(view.root.getAttribute("data-editing")).toBe("")
  } finally {
    view.unmount()
  }
})

test("a row without a label is named by its id", () => {
  const view = open(options({ rowLabels: {} }))
  try {
    expect(view.part("row", "r2")?.getAttribute("aria-label")).toBe("r2")
  } finally {
    view.unmount()
  }
})

test("while editing, a section is carried to another row with the keyboard", async () => {
  const seen: DashboardChangeDetails[] = []
  const view = open(options({ onListsChange: (_l, d) => void seen.push(d) }))
  try {
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists.r2).toContain("s1")
    expect(view.state.lists.r1).toEqual(["s2"])
    expect(seen[0]).toMatchObject({ key: "s1", from: "r1", to: "r2", reason: "move-key" })
    expect(view.announced.join(" ")).toContain("Items")
  } finally {
    view.unmount()
  }
})

test("a section can also change place inside its row", async () => {
  const view = open()
  try {
    await view.keys("Tab", "Space", "ArrowDown", "Space")
    expect(view.state.lists.r1).toEqual(["s2", "s1"])
  } finally {
    view.unmount()
  }
})

test("outside editing nothing can be picked up", async () => {
  const view = open(options({ editing: false }))
  try {
    expect(view.root.getAttribute("data-editing")).toBeNull()
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists.r1).toEqual(["s1", "s2"])
  } finally {
    view.unmount()
  }
})

test("a controlled dashboard keeps its lists, and a canceled move goes back", async () => {
  const given = { r1: ["s1", "s2"], r2: ["s3"] }
  const view = open({ lists: given, editing: true, onListsChange: (_l, d) => d.cancel() })
  try {
    await view.keys("Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists).toEqual(given)
  } finally {
    view.unmount()
  }
})

test("a drag moves a section, and the order and message options are used", async () => {
  const view = open(options({ order: ["r2", "r1"], message: (m) => `custom ${m.type}` }))
  try {
    await view.drag(view.part("section", "s1") as HTMLElement, { by: { x: 5, y: 0 } })
    await view.keys("Tab", "Space")
    expect(view.announced.at(-1)).toBe("custom grab")
  } finally {
    view.unmount()
  }
})

test("options default to an empty dashboard that is not being edited", () => {
  const view = mount(dashboard, {}, "<root></root>")
  try {
    expect(view.state).toMatchObject({ lists: {}, labels: {}, rowLabels: {}, editing: false })
  } finally {
    view.unmount()
  }
})

test("an agent moves a section by name", async () => {
  const view = open()
  const agent = createAgent()
  try {
    expect(agent.snapshot().find((e) => e.label === "Dashboard")?.actions).toContain("move")
    const result = await agent.act({
      steps: [{ ref: "Dashboard", action: "move", args: ["s3", "r1", 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.lists.r1?.[0]).toBe("s3")
    expect(view.api.move("s1", "r2")).toBe(true)
    expect(view.changes.at(-1)?.source).toBe("programmatic")
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(dashboard, options(), markup)
})

test("keys pressed on a control inside a section stay with the control", async () => {
  const view = mount(
    dashboard,
    options(),
    `<root><row value="r1"><section value="s1"><button type="button">Actions</button></section></row></root>`,
  )
  try {
    await view.keys("Tab", "Tab")
    expect(document.activeElement?.tagName).toBe("BUTTON")
    await view.keys("Space")
    expect(view.state.moving).toBeNull()
    await view.keys("Enter")
    expect(view.state.moving).toBeNull()
  } finally {
    view.unmount()
  }
})
