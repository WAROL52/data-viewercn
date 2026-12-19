import assert from "node:assert/strict"
import { test } from "node:test"
import { boardPatch, buildBoard, defaultColumnKey } from "./board.ts"
import { field } from "./fields.ts"
import { defaultState } from "./state.ts"

const fields = {
  title: field.text(),
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
}
const items = [
  { id: 1, status: "todo", team: "a" },
  { id: 2, status: "done", team: "b" },
  { id: 3, status: "", team: "a" },
  { id: 4, status: "odd", team: "a" },
]

test("defaultColumnKey is the first select field", () => {
  assert.equal(defaultColumnKey(fields), "status")
  assert.equal(defaultColumnKey({ a: field.text() }), undefined)
})

test("columns come from options, seen values and empty", () => {
  const board = buildBoard(items, fields, defaultState())
  assert.equal(board.columnKey, "status")
  assert.deepEqual(
    board.columns.map((c) => c.key),
    ["todo", "done", "odd", ""],
  )
  assert.deepEqual(board.columns[0], { key: "todo", label: "To do", color: "red" })
  assert.equal(board.lanes.length, 1)
  assert.deepEqual(
    board.lanes[0]?.cells.map((c) => c.length),
    [1, 1, 1, 1],
  )
})

test("swimlanes use the group key and columns can be chosen", () => {
  const board = buildBoard(items, fields, { ...defaultState(), group: "team", columns: "team" })
  assert.deepEqual(
    board.columns.map((c) => c.key),
    ["a", "b"],
  )
  assert.deepEqual(
    board.lanes.map((l) => l.key),
    ["a", "b"],
  )
  assert.equal(board.lanes[0]?.cells[0]?.length, 3)
  const empty = buildBoard([{ id: 9, team: "" }], fields, { ...defaultState(), group: "team" })
  assert.equal(empty.lanes[0]?.label, "")
})

test("without a select field there is a single column", () => {
  const board = buildBoard([{ id: 1 }], { title: field.text() }, defaultState())
  assert.equal(board.columnKey, undefined)
  assert.deepEqual(board.columns, [{ key: "", label: "" }])
  assert.deepEqual(boardPatch(board, "", ""), {})
})

test("boardPatch sets column and lane, empty becomes null", () => {
  const board = buildBoard(items, fields, { ...defaultState(), group: "team" })
  assert.deepEqual(boardPatch(board, "done", "b"), { status: "done", team: "b" })
  assert.deepEqual(boardPatch(board, "", ""), { status: null, team: null })
})

test("columns can use a field without options", () => {
  const board = buildBoard([{ id: 1, title: "x" }], fields, { ...defaultState(), columns: "title" })
  assert.deepEqual(
    board.columns.map((c) => c.key),
    ["x"],
  )
})
