import assert from "node:assert/strict"
import { test } from "vitest"
import { field } from "./fields.ts"
import {
  defaultState,
  parseState,
  resolveChart,
  serializeState,
  URL_SCHEMA_VERSION,
  type ViewState,
} from "./state.ts"

const fields = {
  title: field.text(),
  status: field.select([{ value: "a" }]),
  points: field.number(),
  due: field.date(),
}

test("the schema version is 1", () => {
  assert.equal(URL_SCHEMA_VERSION, 2)
})

test("a default state has an empty URL and parses back", () => {
  assert.equal(serializeState(defaultState()).toString(), "")
  assert.deepEqual(parseState(new URLSearchParams(), fields), defaultState())
})

test("a full state round-trips through the URL", () => {
  const state: ViewState = {
    layout: "chart",
    q: 'status:"In progress" OR -title:x',
    sort: [
      { field: "due", dir: "asc" },
      { field: "title", dir: "desc" },
    ],
    group: "status",
    columns: "status",
    slice: "status",
    sliceValue: "a",
    aggregate: { op: "sum", field: "points" },
    fields: ["title", "due"],
    zoom: "week",
    start: "due",
    end: "due",
    chart: {
      type: "stacked-column",
      x: "status",
      group: "title",
      y: { op: "avg", field: "points" },
      flags: ["legend", "values"],
      stats: ["total", "median"],
      sort: "desc",
      maxSlices: 5,
    },
    item: "42",
    view: "v1",
  }
  const params = serializeState(state)
  assert.deepEqual(parseState(params, fields), state)
  assert.deepEqual(parseState(Object.fromEntries(params), fields), state)
})

test("invalid values fall back to defaults", () => {
  const state = parseState(
    {
      layout: "nope",
      sort: "ghost:asc,title:sideways",
      group: "ghost",
      columns: "ghost",
      slice: "ghost",
      sliceValue: "x",
      agg: "sum:ghost",
      fields: "ghost",
      zoom: "decade",
      start: "ghost",
      end: "ghost",
      chart: "bubble",
      x: "ghost",
      cgroup: "ghost",
      y: "median:points",
      cflags: "ghost,values",
      cstats: "ghost",
      csort: "up",
      cmax: "-2",
    },
    fields,
  )
  assert.deepEqual(state.sort, [{ field: "title", dir: "asc" }])
  assert.deepEqual(state.chart, { flags: ["values"] })
  assert.equal(state.layout, "table")
  assert.equal(state.group, undefined)
  assert.equal(state.slice, undefined)
  assert.equal(state.sliceValue, undefined)
  assert.deepEqual(state.aggregate, { op: "count" })
  assert.equal(state.zoom, "month")
})

test("count aggregate and list-valued params", () => {
  const state = parseState(
    { agg: "count:points", chart: "pie", y: "count", sort: ["title:desc", "x"] },
    fields,
  )
  assert.deepEqual(state.aggregate, { op: "count" })
  assert.deepEqual(state.chart, { type: "pie", y: { op: "count" } })
  assert.deepEqual(state.sort, [{ field: "title", dir: "desc" }])
  assert.deepEqual(serializeState(state).get("y"), "count")
  assert.equal(parseState({ cmax: "abc" }, fields).chart, undefined)
})

test("a newer URL version is ignored", () => {
  assert.deepEqual(parseState({ v: "3", layout: "board" }, fields), defaultState())
  assert.equal(parseState({ v: "2", layout: "board" }, fields).layout, "board")
})

test("repeated list params are joined", () => {
  const p = new URLSearchParams(
    "sort=title:asc&sort=due:desc&cflags=&cflags=legend&x=status&x=title",
  )
  const state = parseState(p, fields)
  assert.deepEqual(
    state.sort.map((s) => s.field),
    ["title", "due"],
  )
  assert.deepEqual(state.chart?.flags, ["legend"])
  assert.equal(state.chart?.x, "status")
  assert.equal(
    parseState({ sort: ["title:asc", "due:desc"], x: ["status", "title"] }, fields).sort.length,
    2,
  )
  assert.equal(parseState({ x: ["status", "title"] }, fields).chart?.x, "status")
})

test("parseState accepts URLSearchParams-like readers", () => {
  const state = parseState({ get: (k: string) => (k === "q" ? "x" : null) }, fields)
  assert.equal(state.q, "x")
})

test("a chart with empty flags keeps them empty", () => {
  const state = parseState({ cflags: "", chart: "bar" }, fields)
  assert.deepEqual(state.chart?.flags, [])
  assert.equal(serializeState(state).get("cflags"), "")
})

test("resolveChart fills gaps from the fields", () => {
  assert.deepEqual(resolveChart(undefined, fields), {
    type: "column",
    x: "status",
    y: { op: "count" },
    flags: ["values"],
    stats: [],
    sort: "none",
  })
  assert.equal(resolveChart(undefined, { a: field.text() }).x, "a")
  assert.equal(resolveChart(undefined, {}).x, "")
  const full = resolveChart(
    {
      type: "pie",
      x: "due",
      group: "status",
      y: { op: "sum", field: "points" },
      flags: [],
      stats: ["max"],
      sort: "asc",
      maxSlices: 3,
    },
    fields,
  )
  assert.equal(full.group, "status")
  assert.equal(full.maxSlices, 3)
  assert.equal(full.type, "pie")
})

test("a slice field without a value leaves the slice unfiltered", () => {
  const state = parseState(new URLSearchParams("slice=status"), fields)
  assert.equal(state.slice, "status")
  assert.equal("sliceValue" in state, false)
})

test("a slice on no value survives the URL", () => {
  const sliced = { ...defaultState(), slice: "title", sliceValue: "" }
  assert.equal(parseState(serializeState(sliced), fields).sliceValue, "")
})

test("the table's separators are part of the view, rows by default", () => {
  const fields = { title: { type: "text" } } as const
  assert.equal(parseState(new URLSearchParams("lines=cells"), fields).lines, "cells")
  assert.equal(parseState(new URLSearchParams("lines=nope"), fields).lines, undefined)
  assert.equal(serializeState({ ...defaultState(), lines: "columns" }).get("lines"), "columns")
  assert.equal(serializeState(defaultState()).has("lines"), false)
})

test("the board's limits, hidden columns and card fields are part of the view", () => {
  const fields = { title: { type: "text" }, points: { type: "number" } } as const
  const state = parseState(
    new URLSearchParams("limits=todo:3,a%3Ab:2,bad,no:0&hidden=done,%&card=points,nope"),
    fields,
  )
  assert.deepEqual(state.limits, { todo: 3, "a:b": 2 })
  assert.deepEqual(state.hidden, ["done", ""])
  assert.deepEqual(state.cardFields, ["points"])
  const out = serializeState(state)
  assert.equal(out.get("limits"), "todo:3,a:b:2")
  assert.equal(out.get("hidden"), "done,%")
  assert.equal(out.get("card"), "points")
})

test("the board's column order is part of the view", () => {
  const fields = { title: { type: "text" } } as const
  const state = parseState(new URLSearchParams("order=done,%,todo"), fields)
  assert.deepEqual(state.columnOrder, ["done", "", "todo"])
  assert.equal(serializeState(state).get("order"), "done,%,todo")
})

test("the roadmap's markers, missing dates and display options are part of the view", () => {
  const fields = { title: { type: "text" }, due: { type: "date" } } as const
  const state = parseState(
    new URLSearchParams("start=-&end=due&markers=due,nope&titles=full&dates=1"),
    fields,
  )
  assert.equal(state.start, "")
  assert.equal(state.end, "due")
  assert.deepEqual(state.markers, ["due"])
  assert.equal(state.fullTitles, true)
  assert.equal(state.showDates, true)
  assert.equal(serializeState(state).toString(), "markers=due&start=-&end=due&titles=full&dates=1")
  assert.equal(parseState(new URLSearchParams("end=-"), fields).end, "")
  assert.equal(serializeState({ ...defaultState(), end: "" }).toString(), "end=-")
})
