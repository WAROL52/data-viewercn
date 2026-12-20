import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { type DashboardChangeDetails, type DashboardOptions, dashboard } from "./dashboard.ts"

const section = (id: string, places: [string, string?][]) =>
  `<section value="${id}"><handle value="${id}">⠿</handle>${places
    .map(
      ([place, block]) =>
        `<place value="${place}">${block ? `<block value="${block}"><grip value="${block}">⠿</grip>${block}</block>` : ""}</place>`,
    )
    .join("")}</section>`
const markup = `<root>${section("r1", [
  ["r1:0", "s1"],
  ["r1:1", "s2"],
])}${section("r2", [["r2:0"]])}</root>`
const options = (extra: Partial<DashboardOptions> = {}): DashboardOptions => ({
  defaultLists: { "r1:0": ["s1"], "r1:1": ["s2"], "r2:0": [] },
  defaultSections: ["r1", "r2"],
  labels: { s1: "Items", s2: "Status" },
  placeLabels: { "r1:0": "Section 1, place 1", "r1:1": "Section 1, place 2", "r2:0": "Section 2" },
  sectionLabels: { r1: "Section 1", r2: "Section 2" },
  label: "Dashboard",
  editing: true,
  ...extra,
})
const open = (opts: DashboardOptions = options()) => mount(dashboard, opts, markup)

test("places, blocks, grips and handles are named", () => {
  const view = open()
  try {
    expect(view.part("place", "r1:0")?.getAttribute("aria-label")).toBe("Section 1, place 1")
    expect(view.part("block", "s1")?.getAttribute("aria-label")).toBe("Items")
    expect(view.part("section", "r1")?.getAttribute("aria-label")).toBe("Section 1")
    expect(view.part("handle", "r1")?.getAttribute("aria-label")).toBe("Section 1")
    expect(view.part("grip", "s1")?.getAttribute("aria-label")).toBe("Items")
    expect(view.root.getAttribute("data-editing")).toBe("")
  } finally {
    view.unmount()
  }
})

test("while editing, a block is carried to another place with the keyboard", async () => {
  const seen: DashboardChangeDetails[] = []
  const view = open(options({ onListsChange: (_l, d) => void seen.push(d) }))
  try {
    await view.keys("Tab", "Tab", "Space", "ArrowRight")
    // The place it would land in says so before the drop.
    expect(view.part("place", "r1:1")?.getAttribute("data-target")).toBe("")
    expect(view.part("place", "r1:0")?.getAttribute("data-target")).toBeNull()
    await view.keys("Space")
    expect(seen[0]).toMatchObject({ key: "s1", from: "r1:0", to: "r1:1", reason: "move-key" })
    expect(view.announced.join(" ")).toContain("Items")
  } finally {
    view.unmount()
  }
})

test("a section is carried up or down by its handle", async () => {
  const view = open()
  try {
    await view.keys("Tab", "Space", "ArrowDown", "Space")
    expect(view.state.sections).toEqual(["r2", "r1"])
    expect(view.announced.join(" ")).toContain("Section 1")
  } finally {
    view.unmount()
  }
})

test("outside editing nothing can be picked up", async () => {
  const view = open(options({ editing: false }))
  try {
    expect(view.root.getAttribute("data-editing")).toBeNull()
    await view.keys("Tab", "Space", "ArrowDown", "Space", "Tab", "Space", "ArrowRight", "Space")
    expect(view.state.sections).toEqual(["r1", "r2"])
    expect(view.state.lists["r1:0"]).toEqual(["s1"])
  } finally {
    view.unmount()
  }
})

test("a controlled dashboard keeps what it is given, and a canceled move goes back", async () => {
  const lists = { "r1:0": ["s1"], "r1:1": ["s2"], "r2:0": [] }
  const sections = ["r1", "r2"]
  const view = open({
    lists,
    sections,
    editing: true,
    onListsChange: (_l, d) => d.cancel(),
    onSectionsChange: (_s, d) => d.cancel(),
  })
  try {
    await view.keys("Tab", "Space", "ArrowDown", "Space", "Tab", "Space", "ArrowRight", "Space")
    expect(view.state.lists).toEqual(lists)
    expect(view.state.sections).toEqual(sections)
  } finally {
    view.unmount()
  }
})

test("drags and the messages given are used", async () => {
  const view = open(
    options({
      message: (m) => `block ${m.type}`,
      sectionMessage: (m) => `section ${m.type}`,
    }),
  )
  try {
    await view.drag(view.part("grip", "s1") as HTMLElement, { by: { x: 5, y: 0 } })
    await view.drag(view.part("handle", "r1") as HTMLElement, { by: { x: 0, y: 5 } })
    await view.keys("Tab", "Space")
    expect(view.announced.at(-1)).toBe("section grab")
    await view.keys("Escape", "Tab", "Space")
    expect(view.announced.at(-1)).toBe("block grab")
  } finally {
    view.unmount()
  }
})

test("options default to an empty dashboard that is not being edited", () => {
  const view = mount(dashboard, {}, "<root></root>")
  try {
    expect(view.state).toMatchObject({ lists: {}, sections: [], labels: {}, editing: false })
  } finally {
    view.unmount()
  }
})

test("an agent moves blocks and sections by name", async () => {
  const view = open()
  const agent = createAgent()
  try {
    const found = agent.snapshot().find((e) => e.label === "Dashboard")
    expect(found?.actions).toEqual(expect.arrayContaining(["move", "moveSection"]))
    const result = await agent.act({
      steps: [
        { ref: "Dashboard", action: "move", args: ["s1", "r2:0"] },
        { ref: "Dashboard", action: "moveSection", args: ["r2", 0] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.lists["r2:0"]).toEqual(["s1"])
    expect(view.state.sections).toEqual(["r2", "r1"])
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(dashboard, options(), markup)
})

test("keys pressed on what a block holds don't move it", async () => {
  const view = mount(
    dashboard,
    options(),
    `<root><section value="r1"><place value="r1:0"><block value="s1"><button type="button">Actions</button></block></place></section></root>`,
  )
  try {
    await view.keys("Tab")
    expect(document.activeElement?.textContent).toBe("Actions")
    await view.keys("Space")
    expect(view.state.moving).toBeNull()
  } finally {
    view.unmount()
  }
})
