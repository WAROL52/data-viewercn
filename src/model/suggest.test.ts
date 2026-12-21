import assert from "node:assert/strict"
import { test } from "vitest"
import { field } from "./fields.ts"
import { type Suggestion, suggest } from "./suggest.ts"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "Todo", color: "#d97706" }, { value: "In progress" }], {
    label: "Status",
  }),
  owner: field.text({ label: "Blocked by" }),
  points: field.number(),
  due: field.date(),
  done: field.boolean(),
  sprint: field.select([{ value: "s1", start: "2026-03-01", end: "2026-03-07" }]),
}
const items = [
  { id: 1, title: "Login page", status: "Todo", owner: ["ana", "bo"], points: 3 },
  { id: 2, title: "Cart", status: "Todo", owner: "me", points: 8 },
]
/** The suggestions at the `|` of a query, or at its end. */
const at = (text: string, me?: string) => {
  const caret = text.includes("|") ? text.indexOf("|") : text.length
  return suggest(text.replace("|", ""), caret, { fields, items, ...(me ? { me } : {}) })
}
const names = (list: Suggestion[]) => list.map((s) => `${s.kind}:${s.name}`)
const results = (text: string, me?: string) => {
  const found = at(text, me)
  const q = text.replace("|", "")
  return found.options.map((s) => q.slice(0, found.from) + s.insert + q.slice(found.to))
}

test("an empty field lists the fields, then AND, OR and Exclude", () => {
  assert.deepEqual(names(at("").options), [
    "field:title",
    "field:status",
    "field:owner",
    "field:points",
    "field:due",
    "field:done",
    "field:sprint",
    "operator:and",
    "operator:or",
    "operator:exclude",
  ])
  assert.deepEqual(results("")[0], "title:")
  assert.deepEqual(results("").slice(-3), ["AND ", "OR ", "-"])
  assert.equal(at("").options[0]?.more, true)
})

test("typing narrows the fields, by key or label; other words suggest nothing", () => {
  assert.deepEqual(names(at("stat").options), ["field:status"])
  assert.deepEqual(results("login blo"), ["login owner:"])
  assert.deepEqual(results("-poi"), ["-points:"])
  assert.deepEqual(at("zzz").options, [])
})

test("after a field: none, some, exclude, then its values", () => {
  assert.deepEqual(names(at("status:").options), [
    "no:status",
    "has:status",
    "exclude:status",
    "value:Todo",
    "value:In progress",
  ])
  assert.deepEqual(results("status:"), [
    "no:status",
    "has:status",
    "-status:",
    "status:Todo",
    'status:"In progress"',
  ])
  assert.equal(at("status:").options[3]?.color, "#d97706")
  assert.deepEqual(results("-status:"), ["-status:Todo", '-status:"In progress"'])
})

test("a partial value narrows them, and after a comma the chosen ones are left out", () => {
  assert.deepEqual(results("status:prog"), ['status:"In progress"'])
  assert.deepEqual(results("status:Todo,"), ['status:Todo,"In progress"'])
  assert.deepEqual(results("status:| points:3"), [
    "no:status points:3",
    "has:status points:3",
    "-status: points:3",
    "status:Todo points:3",
    'status:"In progress" points:3',
  ])
})

test("text and number fields offer the values the items hold, titles with their id", () => {
  assert.deepEqual(results("owner:a"), ["owner:ana"])
  assert.deepEqual(results("points:").slice(3), ["points:3", "points:8"])
  const titles = at("title:").options.filter((s) => s.kind === "value")
  assert.deepEqual(
    titles.map((s) => [s.name, s.detail]),
    [
      ["Cart", "#2"],
      ["Login page", "#1"],
    ],
  )
  assert.deepEqual(results("owner:", "me").slice(3), [
    "owner:@me",
    "owner:ana",
    "owner:bo",
    "owner:me",
  ])
})

test("dates, booleans and iterations have keywords", () => {
  assert.deepEqual(results("due:@").slice(0, 2), ["due:@today", "due:@today..@today+7"])
  assert.deepEqual(results("done:").slice(3), ["done:yes", "done:no"])
  assert.deepEqual(results("sprint:@"), ["sprint:@previous", "sprint:@current", "sprint:@next"])
})

test("after has: and no: come the field names", () => {
  assert.deepEqual(results("no:poi"), ["no:points"])
  assert.deepEqual(results("-has:sta"), ["-has:status"])
  assert.deepEqual(at("unknown:x").options, [])
})

test("empty values are not offered, and a select without options offers none", () => {
  const found = suggest("tag:", 4, {
    fields: { title: field.text(), tag: field.text(), kind: { type: "select" } },
    items: [{ id: 1, title: "a", tag: ["", null] }],
  })
  assert.deepEqual(names(found.options), ["no:tag", "has:tag", "exclude:tag"])
  assert.equal(
    suggest("kind:", 5, { fields: { kind: { type: "select" } }, items: [] }).options.length,
    3,
  )
})
