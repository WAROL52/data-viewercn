import assert from "node:assert/strict"
import { test } from "vitest"
import { buildBoard } from "./board.ts"
import { serverResult, slicesOf } from "./engine.ts"
import { field, valueKey } from "./fields.ts"
import { defaultState } from "./state.ts"
import { buildTable } from "./table.ts"

const fields = {
  title: field.text(),
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }]),
  priority: field.select([{ value: "p0", color: "blue" }, { value: "p1" }]),
}
const items = [{ id: 1, title: "a", status: "todo", priority: "p0" }]

test("the pages sent make the view, with the server's numbers", () => {
  const result = serverResult(
    items,
    {
      total: 40,
      groups: [
        {
          key: "todo",
          count: 30,
          aggregate: 30,
          spread: {
            field: "priority",
            counts: [
              { value: "p0", count: 20 },
              { value: "", count: 10 },
            ],
          },
        },
        { key: "", count: 10, aggregate: 10 },
      ],
      slices: [{ value: "done", count: 2 }],
    },
    fields,
    "status",
  )
  assert.equal(result.total, 40)
  assert.deepEqual(
    result.groups?.map((g) => [g.key, g.label, g.items.length, g.count]),
    [
      ["todo", "To do", 1, 30],
      ["", "", 0, 10],
    ],
  )
  assert.deepEqual(result.slices, [{ value: "done", count: 2 }])

  const rows = buildTable(result, fields, { ...defaultState(), group: "status" }).rows
  const head = rows[0]
  assert.ok(head?.kind === "group")
  assert.equal(head.count, 30)
  assert.deepEqual(head.spread, {
    field: "priority",
    shares: [
      { value: "p0", label: "p0", color: "blue", count: 20 },
      { value: "", label: "", count: 10 },
    ],
  })
})

test("the values of a list are written apart", () => {
  assert.equal(valueKey(field.text(), ["ui", "data"]), "ui, data")
  assert.equal(valueKey(field.text(), []), "")
})

test("a board has the lanes and columns a server counted, cards sent or not", () => {
  const state = {
    ...defaultState(),
    layout: "board" as const,
    columns: "status",
    group: "priority",
  }
  const result = serverResult(
    [],
    {
      total: 3,
      groups: [{ key: "p1", count: 3, aggregate: 3 }],
      columns: [{ key: "waiting", count: 3, aggregate: 3 }],
    },
    fields,
    "priority",
  )
  const board = buildBoard(result.items, fields, state, result)
  assert.deepEqual(
    board.columns.map((c) => c.key),
    ["todo", "done", "waiting"],
  )
  assert.deepEqual(
    board.lanes.map((l) => l.key),
    ["p1"],
  )
})

test("without groups or slices, the items are the view", () => {
  assert.deepEqual(serverResult(items, { total: 1 }, fields), {
    items,
    filtered: items,
    total: 1,
    groups: null,
  })
})

test("slice counts of a field with no options are those given", () => {
  assert.deepEqual(slicesOf(fields, "title", [{ value: "a", count: 2 }]), [
    { value: "a", label: "a", count: 2 },
  ])
  assert.deepEqual(slicesOf(fields, "gone", []), [])
})

test("slice counts name every option, those with none too", () => {
  assert.deepEqual(
    slicesOf(fields, "status", [
      { value: "", count: 3 },
      { value: "done", count: 2 },
    ]),
    [
      { value: "todo", label: "To do", count: 0 },
      { value: "done", label: "done", count: 2 },
      { value: "", label: "", count: 3 },
    ],
  )
})
