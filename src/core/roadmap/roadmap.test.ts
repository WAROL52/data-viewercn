import { createAgent } from "@ui-sdk/core/agent"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import {
  type RoadmapChangeDetails,
  type RoadmapOptions,
  type RoadmapSpan,
  roadmap,
} from "./roadmap.ts"

const markup = `<root>
  <track value="Ana"><bar value="a">Login<handle value="a-start" edge="start"></handle><handle value="a-end" edge="end"></handle></bar></track>
  <track value="Bo"><bar value="b">Cart</bar></track>
</root>`

const spans = (): RoadmapSpan[] => [
  { id: "a", track: "Ana", start: 2, end: 6, title: "Login" },
  { id: "b", track: "Bo", start: 10, end: 14, title: "Cart" },
]
const options = (extra: Partial<RoadmapOptions> = {}): RoadmapOptions => ({
  defaultSpans: spans(),
  min: 0,
  max: 30,
  tracks: ["Ana", "Bo"],
  label: "Roadmap",
  ...extra,
})
const open = (opts: RoadmapOptions = options(), html = markup) => mount(roadmap, opts, html)

test("a bar is a named group with one tab stop and a role description", () => {
  const view = open()
  try {
    const bar = view.part("bar", "a") as HTMLElement
    expect(bar.getAttribute("role")).toBe("group")
    expect(bar.getAttribute("aria-label")).toBe("Login")
    expect(bar.getAttribute("aria-roledescription")).toBe("roadmap bar")
    expect(bar.getAttribute("tabindex")).toBe("0")
    expect(view.root.getAttribute("aria-label")).toBe("Roadmap")
  } finally {
    view.unmount()
  }
})

test("describe names the bars for screen readers and for the announcements", async () => {
  const view = open(options({ describe: (s: RoadmapSpan) => `${s.title}, ${s.track}` }))
  try {
    expect(view.part("bar", "a")?.getAttribute("aria-label")).toBe("Login, Ana")
    await view.keys("Tab", "ArrowRight")
    expect(view.announced.at(-1)).toContain("Login, Ana")
  } finally {
    view.unmount()
  }
})

test("arrow keys move a bar a day, Shift resizes its end, and the change is reported", async () => {
  const seen: RoadmapChangeDetails[] = []
  const view = open(
    options({ onSpansChange: (_s: unknown, d: RoadmapChangeDetails) => seen.push(d) }),
  )
  try {
    await view.keys("Tab", "ArrowRight")
    expect(view.state.spans[0]).toMatchObject({ start: 3, end: 7 })
    await view.keys("Shift+ArrowRight")
    expect(view.state.spans[0]?.end).toBe(8)
    expect(seen.map((d) => [d.id, d.action, d.reason, d.source])).toEqual([
      ["a", "move", "move-key", "keyboard"],
      ["a", "resize", "move-key", "keyboard"],
    ])
  } finally {
    view.unmount()
  }
})

test("arrow keys across tracks move a bar to the next track", async () => {
  const view = open()
  try {
    await view.keys("Tab", "ArrowDown")
    expect(view.state.spans[0]?.track).toBe("Bo")
  } finally {
    view.unmount()
  }
})

test("Delete removes the focused bar", async () => {
  const view = open()
  try {
    await view.keys("Tab", "Delete")
    expect(view.state.spans.map((s) => s.id)).toEqual(["b"])
  } finally {
    view.unmount()
  }
})

test("a read-only roadmap changes nothing", async () => {
  const view = open(options({ readOnly: true }))
  try {
    await view.keys("Tab", "ArrowRight", "Delete")
    expect(view.state.spans).toEqual(spans())
  } finally {
    view.unmount()
  }
})

test("a controlled roadmap reports the change and keeps the spans it was given", async () => {
  const given = spans()
  const reasons: string[] = []
  const view = open({
    spans: given,
    min: 0,
    max: 30,
    tracks: ["Ana", "Bo"],
    onSpansChange: (_s, d) => void reasons.push(d.reason),
  })
  try {
    await view.keys("Tab", "ArrowRight")
    expect(reasons).toEqual(["move-key"])
    expect(given[0]?.start).toBe(2)
  } finally {
    view.unmount()
  }
})

test("a canceled change leaves the bar where it was", async () => {
  const view = open(
    options({ onSpansChange: (_s: unknown, d: RoadmapChangeDetails) => d.cancel() }),
  )
  try {
    await view.keys("Tab", "ArrowRight")
    expect(view.state.spans[0]?.start).toBe(2)
  } finally {
    view.unmount()
  }
})

test("a drag moves a bar, and a press on a track or a handle is handled", async () => {
  const view = open()
  try {
    await view.drag(view.part("bar", "a") as HTMLElement, { by: { x: 40, y: 0 } })
    await view.click(view.part("track", "Ana") as HTMLElement)
    expect(view.state.draft).toBeNull()
    expect(view.part("handle", "a-start")?.getAttribute("data-span-edge")).toBe("start")
    expect(view.part("handle", "a-end")?.getAttribute("data-span-edge")).toBe("end")
  } finally {
    view.unmount()
  }
})

test("overlapping bars share a track in lanes", () => {
  const stacked = [
    { id: "a", track: "Ana", start: 2, end: 8, title: "A" },
    { id: "b", track: "Ana", start: 4, end: 10, title: "B" },
  ]
  const view = open(
    options({ defaultSpans: stacked }),
    `<root><track value="Ana"><bar value="a">A</bar><bar value="b">B</bar></track></root>`,
  )
  try {
    expect(view.part("track", "Ana")?.getAttribute("data-lanes")).toBe("2")
    expect(view.part("track", "Ana")?.getAttribute("style")).toContain("--dv-lanes: 2")
    expect(view.part("bar", "a")?.getAttribute("style")).not.toBe(
      view.part("bar", "b")?.getAttribute("style"),
    )
  } finally {
    view.unmount()
  }
})

test("a bar without a span renders bare, and a track without bars has one lane", () => {
  const view = open(
    options({ defaultSpans: [] }),
    `<root><track value="Ana"><bar value="ghost">?</bar></track></root>`,
  )
  try {
    expect(view.part("bar", "ghost")?.getAttribute("style")).toBeNull()
    expect(view.part("track", "Ana")?.getAttribute("data-lanes")).toBe("1")
  } finally {
    view.unmount()
  }
})

test("options default to an empty scale", () => {
  const view = mount(roadmap, {}, `<root></root>`)
  try {
    expect(view.state).toMatchObject({ spans: [], min: 0, max: 0, tracks: [], readOnly: false })
  } finally {
    view.unmount()
  }
})

test("setDates and remove change a bar from code", () => {
  const view = open()
  try {
    expect(view.api.setDates("a", 4, 9)).toBe(true)
    expect(view.state.spans[0]).toMatchObject({ start: 4, end: 9 })
    expect(view.api.remove("b")).toBe(true)
    expect(view.state.spans.map((s) => s.id)).toEqual(["a"])
  } finally {
    view.unmount()
  }
})

test("an agent finds the roadmap by name and sets the dates of a bar", async () => {
  const view = open()
  const agent = createAgent()
  try {
    const entry = agent.snapshot().find((e) => e.label === "Roadmap")
    expect(entry?.actions).toEqual(expect.arrayContaining(["setDates", "remove"]))
    const result = await agent.act({
      steps: [{ ref: "Roadmap", action: "setDates", args: ["b", 12, 20] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.spans[1]).toMatchObject({ start: 12, end: 20 })
    expect(view.changes.at(-1)?.source).toBe("agent")
  } finally {
    view.unmount()
  }
})

test("it renders on the server and works in both reading directions", async () => {
  checkServer(roadmap, options(), markup)
  await checkDirection(roadmap, options(), markup)
})

test("pressing a bar or Enter on it opens it", async () => {
  const opened: string[] = []
  const view = open(options({ onOpen: (id) => void opened.push(id) }))
  try {
    await view.click(view.part("bar", "b") as HTMLElement)
    await view.keys("Enter")
    expect(opened).toEqual(["b", "b"])
    view.api.open("a")
    expect(opened.at(-1)).toBe("a")
  } finally {
    view.unmount()
  }
})

test("a drag does not open the bar", async () => {
  const opened: string[] = []
  const view = open(options({ onOpen: (id) => void opened.push(id) }))
  try {
    await view.drag(view.part("bar", "a") as HTMLElement, { by: { x: 40, y: 0 } })
    expect(opened).toEqual([])
  } finally {
    view.unmount()
  }
})

test("Up and Down ask to carry a bar to another group, when the roadmap has groups to offer", async () => {
  const seen: [string, number][] = []
  const view = open(options({ onShift: (id, step) => void seen.push([id, step]) }))
  try {
    await view.keys("Tab", "ArrowDown", "ArrowUp", "ArrowRight")
    expect(seen).toEqual([
      ["a", 1],
      ["a", -1],
    ])
    expect(view.state.spans[0]).toMatchObject({ track: "Ana", start: 3 })
  } finally {
    view.unmount()
  }
})

test("a click on an empty track draws the bar the roadmap makes for it, but not by touch", () => {
  const view = open(
    options({
      defaultSpans: [],
      size: 2,
      create: (span) => ({ ...span, id: span.track, title: "New" }),
    }),
    `<root><track value="Ana"></track></root>`,
  )
  try {
    const track = view.part("track", "Ana") as HTMLElement
    track.getBoundingClientRect = () => new DOMRect(0, 0, 300, 20)
    const press = (pointerType: string) => {
      const at = { bubbles: true, button: 0, pointerId: 1, clientX: 50, clientY: 5, pointerType }
      track.dispatchEvent(new PointerEvent("pointerdown", at))
      document.dispatchEvent(new PointerEvent("pointerup", at))
    }
    press("touch")
    expect(view.state.spans).toEqual([])
    press("mouse")
    expect(view.state.spans).toMatchObject([{ id: "Ana", start: 5, end: 7 }])
  } finally {
    view.unmount()
  }
})

test("without a bar to make, a press on a track draws nothing", () => {
  const view = open(
    options({ defaultSpans: [], size: 1 }),
    `<root><track value="Ana"></track></root>`,
  )
  try {
    const track = view.part("track", "Ana") as HTMLElement
    track.getBoundingClientRect = () => new DOMRect(0, 0, 300, 20)
    const at = { bubbles: true, button: 0, pointerId: 1, clientX: 50, clientY: 5 }
    track.dispatchEvent(new PointerEvent("pointerdown", at))
    document.dispatchEvent(new PointerEvent("pointerup", at))
    expect(view.state.spans).toEqual([])
  } finally {
    view.unmount()
  }
})
