import assert from "node:assert/strict"
import { test } from "vitest"
import { runView } from "./engine.ts"
import { field } from "./fields.ts"
import { defaultState } from "./state.ts"
import {
  buildTable,
  cellText,
  formatAggregate,
  isEditable,
  moveColumn,
  nextSort,
  parseCell,
} from "./table.ts"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number(),
  due: field.date(),
  ok: field.boolean({ editable: false }),
}
const items = [
  { id: 1, title: "A", status: "todo", points: 3, due: "2026-03-01", ok: true },
  { id: 2, title: "B", status: "done", points: 5, due: null, ok: false },
]

test("the sort cycle goes ascending, descending, then off, and a new field starts ascending", () => {
  assert.deepEqual(nextSort([], "a"), [{ field: "a", dir: "asc" }])
  assert.deepEqual(nextSort([{ field: "a", dir: "asc" }], "a"), [{ field: "a", dir: "desc" }])
  assert.deepEqual(nextSort([{ field: "a", dir: "desc" }], "a"), [])
  assert.deepEqual(nextSort([{ field: "a", dir: "desc" }], "b"), [{ field: "b", dir: "asc" }])
})

test("columns follow the fields option and carry their label and sort", () => {
  const state = {
    ...defaultState(),
    fields: ["status", "title"],
    sort: [{ field: "title", dir: "desc" as const }],
  }
  const table = buildTable(runView(items, fields, state), fields, state)
  assert.deepEqual(
    table.columns.map((c) => [c.key, c.label, c.sort]),
    [
      ["status", "status", "none"],
      ["title", "Title", "desc"],
    ],
  )
  assert.equal(
    buildTable(runView(items, fields, defaultState()), fields, defaultState()).columns.length,
    5,
  )
})

test("rows are items, or group headers followed by their items", () => {
  const flat = buildTable(runView(items, fields, defaultState()), fields, defaultState())
  assert.deepEqual(
    flat.rows.map((r) => r.kind),
    ["item", "item"],
  )
  const state = {
    ...defaultState(),
    group: "status",
    aggregate: { op: "sum" as const, field: "points" },
  }
  const grouped = buildTable(runView(items, fields, state), fields, state)
  assert.deepEqual(
    grouped.rows.map((r) => r.kind),
    ["group", "item", "group", "item"],
  )
  assert.deepEqual(grouped.rows[0], {
    kind: "group",
    key: "todo",
    label: "To do",
    count: 1,
    aggregate: 3,
    closed: false,
  })
  assert.equal((grouped.rows[1] as { id: string }).id, "1")
})

test("cell text by type", () => {
  assert.equal(cellText(fields.status, "todo"), "To do")
  assert.equal(cellText(fields.points, 1234.5, "en"), "1,234.5")
  assert.equal(cellText(fields.due, "2026-03-01", "en"), "Mar 1, 2026")
  assert.equal(cellText(fields.ok, true), "✓")
  assert.equal(cellText(fields.ok, false), "✗")
  assert.equal(cellText(fields.title, "Hi"), "Hi")
  assert.equal(cellText(undefined, "raw"), "raw")
  assert.equal(cellText(fields.title, null), "")
})

test("aggregates are numbers, dates or a dash", () => {
  assert.equal(formatAggregate(null), "–")
  assert.equal(formatAggregate(1500, "en"), "1,500")
  assert.equal(formatAggregate("2026-03-01", "en"), "Mar 1, 2026")
})

test("a field is editable unless it says otherwise or does not exist", () => {
  assert.equal(isEditable(fields.title), true)
  assert.equal(isEditable(fields.ok), false)
  assert.equal(isEditable(undefined), false)
})

test("typed text becomes a value, or an error to show", () => {
  assert.deepEqual(parseCell(fields.title, "  Hi "), { ok: true, value: "Hi" })
  assert.deepEqual(parseCell(fields.title, " "), { ok: true, value: null })
  assert.deepEqual(parseCell(fields.points, "4.5"), { ok: true, value: 4.5 })
  assert.deepEqual(parseCell(fields.points, "x"), { ok: false, error: "edit.invalidNumber" })
  assert.deepEqual(parseCell(fields.due, "2026-03-05"), { ok: true, value: "2026-03-05" })
  assert.deepEqual(parseCell(fields.due, "2026-13-45"), { ok: false, error: "edit.invalidDate" })
  assert.deepEqual(parseCell(fields.due, "5 March"), { ok: false, error: "edit.invalidDate" })
  assert.deepEqual(parseCell(fields.status, "to do"), { ok: true, value: "todo" })
  assert.deepEqual(parseCell(fields.status, "DONE"), { ok: true, value: "done" })
  assert.deepEqual(parseCell(fields.status, "nope"), {
    ok: false,
    error: "edit.invalidOption",
    params: { options: "To do, done" },
  })
  assert.deepEqual(parseCell({ type: "select" }, "x"), {
    ok: false,
    error: "edit.invalidOption",
    params: { options: "" },
  })
  assert.deepEqual(parseCell(fields.ok, "Yes"), { ok: true, value: true })
  assert.deepEqual(parseCell(fields.ok, "no"), { ok: true, value: false })
})

test("a column moves among the others, the title staying first", () => {
  const keys = ["title", "a", "b", "c"]
  assert.deepEqual(moveColumn(keys, "b", "left", "title"), ["title", "b", "a", "c"])
  assert.deepEqual(moveColumn(keys, "b", "right", "title"), ["title", "a", "c", "b"])
  assert.deepEqual(moveColumn(keys, "c", "start", "title"), ["title", "c", "a", "b"])
  assert.deepEqual(moveColumn(keys, "a", "end", "title"), ["title", "b", "c", "a"])
  assert.deepEqual(moveColumn(keys, "a", "left", "title"), keys)
  assert.deepEqual(moveColumn(keys, "title", "right", "title"), keys)
  assert.deepEqual(moveColumn(["a", "b"], "b", "left"), ["b", "a"])
})

test("a closed group keeps its header alone, and each group says what it holds", () => {
  const state = { ...defaultState(), group: "status" }
  const open = buildTable(runView(items, fields, state), fields, state)
  const [first] = open.rows
  assert.ok(first?.kind === "group")
  const closedState = { ...state, closed: [first.key] }
  const shut = buildTable(runView(items, fields, closedState), fields, closedState)
  assert.equal(shut.rows.length, open.rows.length - first.count)
  assert.ok(shut.rows[0]?.kind === "group" && shut.rows[0].closed && !first.closed)
})
