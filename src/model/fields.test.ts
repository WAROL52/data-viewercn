import assert from "node:assert/strict"
import { test } from "vitest"
import {
  compareValues,
  defineFields,
  field,
  fieldLabel,
  fieldsFromSchema,
  itemTitle,
  optionLabel,
  valueKey,
} from "./fields.ts"

test("field builders set the type and keep options", () => {
  assert.deepEqual(field.text(), { type: "text" })
  assert.deepEqual(field.number({ label: "Pts" }), { label: "Pts", type: "number" })
  assert.equal(field.date().type, "date")
  assert.equal(field.boolean().type, "boolean")
  assert.deepEqual(field.select([{ value: "a" }], { label: "S" }), {
    label: "S",
    type: "select",
    options: [{ value: "a" }],
  })
})

test("defineFields returns its argument", () => {
  const f = { a: field.text() }
  assert.equal(defineFields(f), f)
})

test("fieldsFromSchema maps JSON Schema properties", () => {
  const fields = fieldsFromSchema({
    properties: {
      title: { type: "string" },
      status: { enum: ["todo", "done"], title: "Status" },
      points: { type: "integer" },
      ratio: { type: ["number", "null"] },
      done: { type: "boolean" },
      due: { type: "string", format: "date" },
      at: { type: "string", format: "date-time" },
      any: {},
      nested: { type: "object" },
      list: { type: "array" },
    },
  })
  assert.deepEqual(Object.keys(fields), [
    "title",
    "status",
    "points",
    "ratio",
    "done",
    "due",
    "at",
    "any",
  ])
  assert.deepEqual(fields.status, {
    type: "select",
    label: "Status",
    options: [{ value: "todo" }, { value: "done" }],
  })
  assert.equal(fields.points?.type, "number")
  assert.equal(fields.ratio?.type, "number")
  assert.equal(fields.done?.type, "boolean")
  assert.equal(fields.due?.type, "date")
  assert.equal(fields.at?.type, "date")
  assert.equal(fields.any?.type, "text")
  assert.deepEqual(fieldsFromSchema({}), {})
})

test("fieldLabel falls back to the key", () => {
  assert.equal(fieldLabel("a", field.text({ label: "A!" })), "A!")
  assert.equal(fieldLabel("a", field.text()), "a")
  assert.equal(fieldLabel("a", undefined), "a")
})

test("valueKey normalizes cells", () => {
  assert.equal(valueKey(field.text(), null), "")
  assert.equal(valueKey(field.text(), undefined), "")
  assert.equal(valueKey(field.text(), ""), "")
  assert.equal(valueKey(field.number(), 3), "3")
  assert.equal(valueKey(field.date(), "2026-03-04T10:00:00Z"), "2026-03-04")
  assert.equal(valueKey(undefined, true), "true")
})

test("optionLabel uses the option label when there is one", () => {
  const f = field.select([{ value: "a", label: "Alpha" }, { value: "b" }])
  assert.equal(optionLabel(f, "a"), "Alpha")
  assert.equal(optionLabel(f, "b"), "b")
  assert.equal(optionLabel(f, "z"), "z")
  assert.equal(optionLabel(undefined, "z"), "z")
})

test("compareValues orders by type", () => {
  assert.ok(compareValues(field.number(), "2", "10") < 0)
  const s = field.select([{ value: "low" }, { value: "high" }])
  assert.ok(compareValues(s, "low", "high") < 0)
  assert.ok(compareValues(s, "high", "other") < 0)
  assert.ok(compareValues(s, "other", "high") > 0)
  assert.equal(compareValues(s, "x", "x"), 0)
  assert.ok(compareValues(s, "x", "y") < 0)
  assert.ok(compareValues(s, "y", "x") > 0)
  assert.ok(compareValues(field.text(), "a", "b") < 0)
  assert.ok(compareValues(undefined, "b", "a") > 0)
  assert.equal(compareValues(field.select([]), "a", "a"), 0)
})

test("itemTitle is the first text field with a value, else the id", () => {
  const fields = defineFields({
    status: field.select([{ value: "a" }]),
    title: field.text(),
    note: field.text(),
  })
  assert.equal(itemTitle({ id: 1, title: "Login", note: "x" }, fields), "Login")
  assert.equal(itemTitle({ id: 2, title: "", note: "n" }, fields), "n")
  assert.equal(itemTitle({ id: 3, title: 4 }, fields), "3")
  assert.equal(itemTitle({ id: 4 }, {}), "4")
})
