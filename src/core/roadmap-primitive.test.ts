import "./ui-env.test.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

const { checkDirection, checkServer, mount } = await import("@ui-sdk/core/testing")
const { createAgent } = await import("@ui-sdk/core/agent")
const { roadmapPrimitive } = await import("./roadmap-primitive.ts")

const markup = `<root><track value="Ana"><bar value="a">Login</bar></track><track value="Bo"><bar value="b">Cart</bar></track></root>`
const options = () => ({
  defaultSpans: [
    { id: "a", track: "Ana", start: 2, end: 6, title: "Login" },
    { id: "b", track: "Bo", start: 10, end: 14, title: "Cart" },
  ],
  min: 0,
  max: 30,
})

test("arrow keys move a bar one day and Shift resizes its end", async () => {
  const view = mount(roadmapPrimitive, options(), markup)
  try {
    await view.keys("Tab", "ArrowRight")
    assert.deepEqual(view.state.spans[0], {
      id: "a",
      track: "Ana",
      start: 3,
      end: 7,
      title: "Login",
    })
    await view.keys("Shift+ArrowRight")
    assert.equal(view.state.spans[0]?.end, 8)
    assert.equal(view.changes.at(-1)?.source, "keyboard")
    assert.ok(view.announced.length > 0)
  } finally {
    view.unmount()
  }
})

test("Delete removes the focused bar", async () => {
  const view = mount(roadmapPrimitive, options(), markup)
  try {
    await view.keys("Tab", "Delete")
    assert.deepEqual(
      view.state.spans.map((s) => s.id),
      ["b"],
    )
  } finally {
    view.unmount()
  }
})

test("a controlled roadmap reports the change and keeps its own spans", async () => {
  const seen: string[] = []
  const spans = options().defaultSpans
  const view = mount(
    roadmapPrimitive,
    {
      spans,
      min: 0,
      max: 30,
      onSpansChange: (_s: unknown, d: { reason: string }) => void seen.push(d.reason),
    },
    markup,
  )
  try {
    await view.keys("Tab", "ArrowRight")
    assert.equal(seen.length, 1)
    assert.equal(spans[0]?.start, 2)
  } finally {
    view.unmount()
  }
})

test("setDates changes both ends, and refuses a range outside the scale", () => {
  const view = mount(roadmapPrimitive, options(), markup)
  try {
    assert.equal(view.api.setDates("a", 4, 9), true)
    assert.deepEqual([view.state.spans[0]?.start, view.state.spans[0]?.end], [4, 9])
    view.api.setDates("a", 40, 50)
    assert.ok((view.state.spans[0]?.end ?? 99) <= 30)
  } finally {
    view.unmount()
  }
})

test("an agent finds the bars by name and moves one", async () => {
  const view = mount(roadmapPrimitive, options(), markup)
  const agent = createAgent()
  try {
    const entry = agent.snapshot().find((e: { label?: string }) => e.label === "Roadmap")
    assert.ok(entry?.actions.includes("setDates"))
    const result = await agent.act({
      steps: [{ ref: "Roadmap", action: "setDates", args: ["b", 12, 20] }],
    })
    assert.equal(result.ok, true, result.error?.message)
    assert.deepEqual([view.state.spans[1]?.start, view.state.spans[1]?.end], [12, 20])
    assert.equal(view.changes.at(-1)?.source, "agent")
  } finally {
    view.unmount()
  }
})

test("it renders on the server and works in both reading directions", async () => {
  checkServer(roadmapPrimitive, options(), markup)
  await checkDirection(roadmapPrimitive, options(), markup)
})

test("options default to an empty scale and a bar without a span renders bare", async () => {
  const view = mount(
    roadmapPrimitive,
    {},
    `<root><track value="Ana"><bar value="ghost">?</bar></track></root>`,
  )
  try {
    assert.deepEqual(view.state.spans, [])
    assert.deepEqual([view.state.min, view.state.max], [0, 0])
    assert.ok(view.part("bar", "ghost")?.getAttribute("style") === null)
  } finally {
    view.unmount()
  }
})

test("pointer presses reach the behavior on a bar and on an empty track", async () => {
  const view = mount(roadmapPrimitive, options(), markup)
  try {
    const bar = view.part("bar", "a") as HTMLElement
    await view.drag(bar, { by: { x: 40, y: 0 } })
    await view.click(view.part("track", "Ana") as HTMLElement)
    assert.ok(view.changes.every((c) => c.key === "spans"))
    assert.equal(view.state.draft, null)
  } finally {
    view.unmount()
  }
})
