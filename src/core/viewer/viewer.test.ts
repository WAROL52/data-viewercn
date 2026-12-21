import { createAgent } from "@ui-sdk/core/agent"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { expect, test } from "vitest"
import { defaultState, type ViewState } from "../../model/state.ts"
import { type ViewerChangeDetails, type ViewerOptions, viewer } from "./viewer.ts"

const markup = "<root></root>"
const open = (options: ViewerOptions = { label: "Issues" }) => mount(viewer, options, markup)

test("the root is a named region that shows the layout", () => {
  const view = open()
  try {
    expect(view.root.getAttribute("role")).toBe("region")
    expect(view.root.getAttribute("aria-label")).toBe("Issues")
    expect(view.root.getAttribute("data-layout")).toBe("table")
    expect(view.state.value).toEqual(defaultState())
  } finally {
    view.unmount()
  }
})

test("each change names its reason, and keeps the rest of the view", () => {
  const seen: [string, string][] = []
  const view = open({
    label: "Issues",
    onValueChange: (v, d) => void seen.push([d.reason, JSON.stringify(v)]),
  })
  try {
    expect(view.api.setLayout("board")).toBe(true)
    expect(view.api.setQuery("status:Todo")).toBe(true)
    expect(view.api.sortBy("title")).toBe(true)
    expect(view.api.sortBy("title")).toBe(true)
    expect(view.api.sortBy("title")).toBe(true)
    expect(view.api.setGroup("status")).toBe(true)
    expect(view.api.setGroup("")).toBe(true)
    expect(view.api.setSlice("team", "a")).toBe(true)
    expect(view.api.setSlice("")).toBe(true)
    expect(view.api.openItem("7")).toBe(true)
    expect(view.api.closeItem()).toBe(true)
    expect(seen.map(([reason]) => reason)).toEqual([
      "layout-press",
      "query-submit",
      "sort-press",
      "sort-press",
      "sort-press",
      "group-change",
      "group-change",
      "slice-change",
      "slice-change",
      "item-open",
      "item-close",
    ])
    expect(view.state.value).toEqual({ ...defaultState(), layout: "board", q: "status:Todo" })
  } finally {
    view.unmount()
  }
})

test("sorting cycles ascending, descending and off", () => {
  const view = open()
  try {
    view.api.sortBy("title")
    expect(view.state.value.sort).toEqual([{ field: "title", dir: "asc" }])
    view.api.sortBy("title")
    expect(view.state.value.sort).toEqual([{ field: "title", dir: "desc" }])
    view.api.sortBy("title")
    expect(view.state.value.sort).toEqual([])
  } finally {
    view.unmount()
  }
})

test("group, slice and item are set and cleared", () => {
  const view = open()
  try {
    view.api.setGroup("status")
    view.api.setSlice("team", "a")
    view.api.openItem("7")
    expect(view.state.value).toMatchObject({
      group: "status",
      slice: "team",
      sliceValue: "a",
      item: "7",
    })
    view.api.setGroup("")
    view.api.setSlice("")
    view.api.closeItem()
    expect(view.state.value).toEqual(defaultState())
  } finally {
    view.unmount()
  }
})

test("setSort sorts by one field in a direction and clears with no field", () => {
  const view = open()
  try {
    expect(view.api.setSort("title")).toBe(true)
    expect(view.state.value.sort).toEqual([{ field: "title", dir: "asc" }])
    expect(view.api.setSort("title", "desc")).toBe(true)
    expect(view.state.value.sort).toEqual([{ field: "title", dir: "desc" }])
    expect(view.api.setSort("")).toBe(true)
    expect(view.state.value.sort).toEqual([])
  } finally {
    view.unmount()
  }
})

test("setZoom sets the time scale, and an unknown scale is refused", () => {
  const reasons: string[] = []
  const view = open({ onValueChange: (_v, d) => void reasons.push(d.reason) })
  try {
    expect(view.api.setZoom("week")).toBe(true)
    expect(view.state.value.zoom).toBe("week")
    expect(view.api.setZoom("decade")).toBe(false)
    expect(reasons).toEqual(["zoom-press"])
  } finally {
    view.unmount()
  }
})

test("a layout that does not exist is refused", () => {
  const view = open()
  try {
    expect(view.api.setLayout("gantt")).toBe(false)
    expect(view.state.value.layout).toBe("table")
  } finally {
    view.unmount()
  }
})

test("apply replaces the whole view, as a saved view does", () => {
  const seen: ViewerChangeDetails[] = []
  const view = open({ onValueChange: (_v, d) => void seen.push(d) })
  try {
    const saved: ViewState = { ...defaultState(), layout: "roadmap", view: "plan" }
    expect(view.api.apply(saved)).toBe(true)
    expect(view.state.value).toEqual(saved)
    expect(seen[0]?.reason).toBe("view-select")
  } finally {
    view.unmount()
  }
})

test("a caller can give its own reason, and a canceled change keeps the view", () => {
  const reasons: string[] = []
  const view = open({
    onValueChange: (_v, d) => {
      reasons.push(d.reason)
      d.cancel()
    },
  })
  try {
    expect(view.api.setQuery("x", { reason: "imperative" })).toBe(false)
    expect(reasons).toEqual(["imperative"])
    expect(view.state.value.q).toBe("")
  } finally {
    view.unmount()
  }
})

test("a controlled viewer reports the change and waits for the URL to give the new view", () => {
  const given = defaultState()
  const view = open({ value: given, onValueChange: () => {} })
  try {
    view.api.setLayout("chart")
    expect(view.state.value).toBe(given)
  } finally {
    view.unmount()
  }
})

test("an agent drives the view by name", async () => {
  const view = open()
  const agent = createAgent()
  try {
    const entry = agent.snapshot().find((e) => e.label === "Issues")
    expect(entry?.actions).toEqual(
      expect.arrayContaining([
        "setLayout",
        "setQuery",
        "sortBy",
        "setGroup",
        "setSlice",
        "openItem",
        "closeItem",
      ]),
    )
    const result = await agent.act({
      steps: [
        { ref: "Issues", action: "setLayout", args: ["board"] },
        { ref: "Issues", action: "setQuery", args: ["bug"] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(view.state.value).toMatchObject({ layout: "board", q: "bug" })
    expect(view.changes.at(-1)?.source).toBe("agent")
  } finally {
    view.unmount()
  }
})

test("it works without a label and renders on the server", () => {
  const view = mount(viewer, {}, markup)
  expect(view.root.getAttribute("aria-label")).toBeNull()
  view.unmount()
  checkServer(viewer, { label: "Issues" }, markup)
})

test("the board's columns and the summed field are set by name, and cleared with none", () => {
  const view = open()
  try {
    view.api.setColumns("priority")
    expect(view.state.value.columns).toBe("priority")
    view.api.setColumns("")
    expect("columns" in view.state.value).toBe(false)
    view.api.setSum("estimate")
    expect(view.state.value.aggregate).toEqual({ op: "sum", field: "estimate" })
    view.api.setSum("")
    expect(view.state.value.aggregate).toEqual({ op: "count" })
  } finally {
    view.unmount()
  }
})

test("setFields chooses the fields shown, none meaning all", () => {
  const view = open()
  try {
    expect(view.api.setFields(["title", "status"])).toBe(true)
    expect(view.state.value.fields).toEqual(["title", "status"])
    view.api.setFields([])
    expect(view.state.value).toEqual(defaultState())
  } finally {
    view.unmount()
  }
})

test("a slice without a value shows everything, and an empty value is a value", () => {
  const view = open()
  try {
    view.api.setSlice("team")
    expect(view.state.value.slice).toBe("team")
    expect("sliceValue" in view.state.value).toBe(false)
    view.api.setSlice("team", "")
    expect(view.state.value.sliceValue).toBe("")
  } finally {
    view.unmount()
  }
})

test("setLines chooses the table's separators, rows being the default", () => {
  const view = open()
  try {
    expect(view.api.setLines("cells")).toBe(true)
    expect(view.state.value.lines).toBe("cells")
    expect(view.api.setLines("rows")).toBe(true)
    expect(view.state.value.lines).toBeUndefined()
    expect(view.api.setLines("dots")).toBe(false)
  } finally {
    view.unmount()
  }
})

test("the board's columns are limited, hidden and forgotten when the column field changes", () => {
  const view = open()
  try {
    expect(view.api.setColumnLimit("todo", 3)).toBe(true)
    expect(view.api.setColumnLimit("done", 2)).toBe(true)
    expect(view.api.setColumnLimit("done", 0)).toBe(true)
    expect(view.state.value.limits).toEqual({ todo: 3 })
    expect(view.api.setColumnLimit("todo", -1)).toBe(true)
    expect(view.state.value.limits).toBeUndefined()
    view.api.setColumnLimit("todo", 3)
    view.api.setHiddenColumns(["done"])
    view.api.setCardFields(["points"])
    expect(view.state.value.hidden).toEqual(["done"])
    view.api.setColumns("team")
    expect(view.state.value.limits).toBeUndefined()
    expect(view.state.value.hidden).toBeUndefined()
    expect(view.state.value.cardFields).toEqual(["points"])
    view.api.setHiddenColumns(["a"])
    view.api.setHiddenColumns([])
    view.api.setCardFields([])
    expect(view.state.value.hidden).toBeUndefined()
    expect(view.state.value.cardFields).toBeUndefined()
  } finally {
    view.unmount()
  }
})

test("setColumnOrder orders the board's columns, forgotten with the column field", () => {
  const view = open()
  try {
    expect(view.api.setColumnOrder(["done", "todo"])).toBe(true)
    expect(view.state.value.columnOrder).toEqual(["done", "todo"])
    view.api.setColumnOrder([])
    expect(view.state.value.columnOrder).toBeUndefined()
    view.api.setColumnOrder(["done"])
    view.api.setColumns("team")
    expect(view.state.value.columnOrder).toBeUndefined()
  } finally {
    view.unmount()
  }
})

test("setChart changes parts of the chart and drops the empty ones", () => {
  const view = open()
  try {
    expect(view.api.setChart({ type: "pie", x: "status", group: "team", maxSlices: 4 })).toBe(true)
    view.api.setChart({ group: "", maxSlices: 0 })
    expect(view.state.value.chart).toEqual({ type: "pie", x: "status" })
    expect(view.api.setChart({ type: "bubble" as "pie" })).toBe(false)
    expect(view.state.value.chart?.type).toBe("pie")
  } finally {
    view.unmount()
  }
})

test("the roadmap's sort, markers, date fields and display options are set", () => {
  const view = open()
  try {
    view.api.setSorts([
      { field: "title", dir: "asc" },
      { field: "points", dir: "desc" },
    ])
    expect(view.state.value.sort).toHaveLength(2)
    view.api.setMarkers(["due"])
    expect(view.state.value.markers).toEqual(["due"])
    view.api.setMarkers([])
    expect(view.state.value.markers).toBeUndefined()
    view.api.setDateField("start", "")
    view.api.setDateField("end", "due")
    expect([view.state.value.start, view.state.value.end]).toEqual(["", "due"])
    view.api.setFullTitles(true)
    view.api.setShowDates(true)
    expect([view.state.value.fullTitles, view.state.value.showDates]).toEqual([true, true])
    view.api.setFullTitles(false)
    view.api.setShowDates(false)
    expect([view.state.value.fullTitles, view.state.value.showDates]).toEqual([
      undefined,
      undefined,
    ])
  } finally {
    view.unmount()
  }
})
