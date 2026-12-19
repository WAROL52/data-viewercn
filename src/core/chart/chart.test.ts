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
