import assert from "node:assert/strict"
import { test } from "node:test"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import {
  click,
  fields,
  items,
  pointer,
  press,
  q,
  qa,
  render,
  setValue,
  width,
  win,
} from "./react-harness.test.ts"
import { RoadmapView } from "./react-roadmap.ts"
import { defaultState, type ViewState } from "./state.ts"

const state = (extra: Partial<ViewState> = {}): ViewState => ({
  ...defaultState(),
  layout: "roadmap",
  zoom: "day",
  ...extra,
})
const props = (extra: Partial<DataViewerProps> = {}): DataViewerProps => ({
  fields,
  data: items,
  state: state(),
  today: "2026-03-08",
  layouts: { roadmap: RoadmapView },
  ...extra,
})

test("bars, ticks, today and unscheduled items are drawn", () => {
  const { container } = render(h(DataViewer, props()))
  assert.equal(qa(container, ".dv-bar").length, 3)
  assert.ok(qa(container, ".dv-tick").length > 10)
  assert.ok(container.querySelector(".dv-today") !== null)
  assert.match(q(container, ".dv-unscheduled").textContent ?? "", /Idea/)
  assert.ok(container.querySelector(".dv-handle") === null)
  assert.match(q(container, ".dv-bar").getAttribute("title") ?? "", /→/)
})

test("zoom links, date field form, groups and a far-away today", () => {
  const seen: ViewState[] = []
  const { container } = render(
    h(
      DataViewer,
      props({
        data: [
          ...items,
          { id: 9, title: "No team", team: "", start: "2026-03-03", end: "2026-03-04" },
        ],
        state: state({ group: "team" }),
        today: "2030-01-01",
        onStateChange: (s) => void seen.push(s),
      }),
    ),
  )
  assert.ok(container.querySelector(".dv-today") === null)
  assert.deepEqual(
    qa(container, ".dv-roadmap-row h4").map((e) => e.textContent),
    ["a", "b", "No value"],
  )
  click(q(container, ".dv-roadmap-bar nav a:nth-child(2)"))
  assert.equal(seen[0]?.zoom, "week")
  setValue(q(container, 'select[name="end"]'), "start")
  assert.equal(seen[1]?.end, "start")
  const single = render(
    h(
      DataViewer,
      props({
        fields: { title: fields.title, due: fields.start },
        data: [{ id: 1, title: "x", due: "2026-03-01" }],
      }),
    ),
  )
  assert.ok(single.container.querySelector('select[name="start"]') === null)
})

test("dragging a bar or its ends reports date patches", () => {
  const patches: Record<string, unknown>[] = []
  const { container } = render(
    h(DataViewer, props({ onItemChange: (_i, p) => void patches.push(p) })),
  )
  width(q(container, ".dv-track"), 100)
  const bar = q(container, '.dv-bar[data-id="1"]')
  pointer(q(bar, ".dv-handle-start"), "pointerdown", 0)
  pointer(win.document, "pointerup", 0)
  assert.equal(patches.length, 0)
  pointer(bar, "pointerdown", 10)
  pointer(win.document, "pointerup", 14)
  assert.deepEqual(Object.keys(patches[0] ?? {}).sort(), ["end", "start"])
  pointer(q(bar, ".dv-handle-start"), "pointerdown", 10)
  pointer(win.document, "pointerup", 12)
  assert.deepEqual(Object.keys(patches[1] ?? {}), ["start"])
  pointer(q(bar, ".dv-handle-end"), "pointerdown", 10)
  pointer(win.document, "pointerup", 12)
  assert.deepEqual(Object.keys(patches[2] ?? {}), ["end"])
  const readOnly = render(h(DataViewer, props()))
  pointer(q(readOnly.container, ".dv-bar"), "pointerdown", 0)
  pointer(win.document, "pointerup", 50)
})

test("arrow keys move a bar a day, shift resizes, other keys do nothing", () => {
  const patches: Record<string, unknown>[] = []
  const { container } = render(
    h(DataViewer, props({ onItemChange: (_i, p) => void patches.push(p) })),
  )
  const bar = q(container, '.dv-bar[data-id="1"]')
  press(bar, "ArrowRight")
  press(bar, "ArrowLeft", { shiftKey: true })
  press(bar, "a")
  assert.deepEqual(patches, [{ start: "2026-03-02", end: "2026-03-11" }, { end: "2026-03-09" }])
  const readOnly = render(h(DataViewer, props()))
  press(q(readOnly.container, ".dv-bar"), "ArrowRight")
})

test("a drag with no measured width still works, and a custom bar renderer is used", () => {
  const patches: Record<string, unknown>[] = []
  const { container } = render(
    h(
      DataViewer,
      props({
        onItemChange: (_i, p) => void patches.push(p),
        renderers: { bar: (i) => `bar-${i.id}` },
      }),
    ),
  )
  assert.match(q(container, ".dv-bar").textContent ?? "", /bar-1/)
  pointer(q(container, ".dv-bar"), "pointerdown", 0)
  pointer(win.document, "pointerup", 0)
  assert.equal(patches.length, 0)
})
