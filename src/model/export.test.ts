import assert from "node:assert/strict"
import { test } from "vitest"
import { toCsv, toJson } from "./export.ts"
import { field } from "./fields.ts"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number({ label: "Points" }),
  due: field.date({ label: "Due" }),
}
const items = [
  { id: 1, title: 'Say "hello", then leave', status: "todo", points: -1234.5, due: "2026-03-01" },
  { id: 2, title: "=HYPERLINK(1)", status: "done", secret: "no" },
]

test("CSV: the labels, then a line per item, as written rather than as shown", () => {
  assert.equal(
    toCsv(items, fields, ["title", "status", "points", "due"]),
    [
      "Title,status,Points,Due",
      '"Say ""hello"", then leave",To do,-1234.5,2026-03-01',
      // A spreadsheet would run this text as a formula: the quote keeps it text.
      "'=HYPERLINK(1),done,,",
    ].join("\r\n"),
  )
})

test("CSV: a text of several lines is one cell", () => {
  assert.equal(toCsv([{ id: 1, title: "a\nb" }], fields, ["title"]), 'Title\r\n"a\nb"')
})

test("JSON: the id and the fields asked for, with their values", () => {
  assert.deepEqual(JSON.parse(toJson(items, ["title", "points"])), [
    { id: 1, title: 'Say "hello", then leave', points: -1234.5 },
    { id: 2, title: "=HYPERLINK(1)" },
  ])
})
