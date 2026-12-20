import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { type ChartOptions, chart } from "./chart.ts"

const markup = `<root>
  <mark value="todo">1</mark><mark value="done">2</mark><mark value="blocked">3</mark>
</root>`
const options = (extra: Partial<ChartOptions> = {}): ChartOptions => ({
  label: "Items by status",
  descriptions: { todo: "To do: 4", done: "Done: 7" },
  ...extra,
})
const open = (opts: ChartOptions = options()) => mount(chart, opts, markup)

test("the chart is a named group of buttons with one tab stop", () => {
  const view = open()
  try {
    expect(view.root.getAttribute("role")).toBe("group")
    expect(view.root.getAttribute("aria-label")).toBe("Items by status")
    expect(view.part("mark", "todo")?.getAttribute("aria-label")).toBe("To do: 4")
    expect(view.part("mark", "blocked")?.getAttribute("aria-label")).toBe("blocked")
    expect(view.root.querySelectorAll('[role="button"][tabindex="0"]')).toHaveLength(1)
  } finally {
    view.unmount()
  }
})

test("arrows move between marks and Enter selects the focused one", async () => {
  const picked: string[] = []
  const reasons: string[] = []
  const view = open(
    options({
      onMarkSelect: (key, details) => {
        picked.push(key)
        reasons.push(details.reason)
      },
    }),
  )
  try {
    await view.keys("Tab", "ArrowRight", "Enter")
    expect(picked).toEqual(["done"])
    await view.click(view.part("mark", "todo") as HTMLElement)
    expect(picked).toEqual(["done", "todo"])
    expect(reasons).toEqual(["mark-press", "mark-press"])
  } finally {
    view.unmount()
  }
})

test("a canceled selection reports false, and no callback still works", () => {
  const view = open(options({ onMarkSelect: (_k, d) => d.cancel() }))
  try {
    expect(view.api.select("todo")).toBe(false)
  } finally {
    view.unmount()
  }
  const bare = mount(chart, {}, markup)
  try {
    expect(bare.api.select("todo")).toBe(true)
    expect(bare.state).toMatchObject({ descriptions: {} })
  } finally {
    bare.unmount()
  }
})

test("an agent selects a mark by name", async () => {
  const picked: string[] = []
  const view = open(options({ onMarkSelect: (key) => void picked.push(key) }))
  const agent = createAgent()
  try {
    expect(agent.snapshot().find((e) => e.label === "Items by status")?.actions).toContain("select")
    const result = await agent.act({
      steps: [{ ref: "Items by status", action: "select", args: ["done"] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(picked).toEqual(["done"])
  } finally {
    view.unmount()
  }
})

test("it renders on the server", () => {
  checkServer(chart, options(), markup)
})

// Two rings: a and b, then what is under each.
const rings = `<root>
  <mark value="a">a</mark><mark value="a1">a1</mark><mark value="a2">a2</mark>
  <mark value="b">b</mark><mark value="b1">b1</mark>
</root>`
const tree = {
  a: { level: 0 },
  a1: { level: 1, parent: "a" },
  a2: { level: 1, parent: "a" },
  b: { level: 0 },
  b1: { level: 1, parent: "b" },
}
const focused = (): string | null | undefined => document.activeElement?.getAttribute("aria-label")

test("in a tree, two arrows stay on a level and two change it", async () => {
  const view = mount(chart, { tree }, rings)
  try {
    const walk = async (key: string, to: string) => {
      await view.keys(key)
      expect(focused()).toBe(to)
    }
    await walk("Tab", "a")
    await walk("ArrowRight", "b")
    await walk("ArrowRight", "b")
    await walk("ArrowDown", "b1")
    await walk("ArrowDown", "b1")
    await walk("ArrowLeft", "a2")
    await walk("Home", "a1")
    await walk("End", "b1")
    await walk("ArrowUp", "b")
    await walk("ArrowUp", "b")
    await walk("x", "b")
  } finally {
    view.unmount()
  }
})

test("levels laid side by side are changed with Left and Right, mirrored right to left", async () => {
  // Levels without parents: a change of level lands on its first mark.
  const columns = {
    a: { level: 0 },
    a1: { level: 1 },
    a2: { level: 1 },
    b: { level: 0 },
    b1: { level: 1 },
  }
  const view = mount(chart, { tree: columns, across: true }, rings)
  try {
    const walk = async (key: string, to: string) => {
      await view.keys(key)
      expect(focused()).toBe(to)
    }
    await walk("Tab", "a")
    await walk("ArrowDown", "b")
    await walk("ArrowRight", "a1")
    await walk("ArrowDown", "a2")
    await walk("ArrowLeft", "a")
    view.root.style.direction = "rtl"
    for (const mark of view.root.querySelectorAll<HTMLElement>('[role="button"]'))
      mark.style.direction = "rtl"
    await walk("ArrowLeft", "a1")
    await walk("ArrowRight", "a")
  } finally {
    view.unmount()
  }
})

test("a mark stays put at the start of its level, and where it has nothing under it", async () => {
  const marks = `<root><mark value="a">a</mark><mark value="a1">a1</mark><mark value="b">b</mark></root>`
  const uneven = { a: { level: 0 }, a1: { level: 1, parent: "a" }, b: { level: 0 } }
  const view = mount(chart, { tree: uneven }, marks)
  try {
    await view.keys("Tab", "ArrowLeft")
    expect(focused()).toBe("a")
    await view.keys("ArrowRight", "ArrowDown")
    expect(focused()).toBe("b")
  } finally {
    view.unmount()
  }
})
