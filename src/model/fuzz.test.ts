/** What a shared link can carry: any text in the URL draws a view, and none takes long. */
import assert from "node:assert/strict"
import { test } from "vitest"
import { draw, filter, forAll, TRAPS, text } from "../test/fuzz"
import { runView, toRequest } from "./engine"
import { defineFields, field, type Item, isDateBound } from "./fields"
import { matchQuery, parseQuery, resolveField, stringifyQuery } from "./query"
import { limitOf, parseState, serializeState } from "./state"

const fields = defineFields({
  title: field.text(),
  status: field.select([{ value: "todo" }, { value: "done" }]),
  estimate: field.number(),
  due: field.date(),
  urgent: field.boolean(),
})

const items: Item[] = [
  { id: 1, title: "Login page", status: "todo", estimate: 3, due: "2026-03-01", urgent: true },
  { id: 2, title: "100% done_now 😀", status: "done", estimate: null, due: null, urgent: false },
  { id: 3, title: "", status: "", estimate: -1.5, due: "2025-12-31", urgent: false },
]

const NAMES = Object.keys(fields)
const WORDS = [...NAMES, "Login", "page", "todo", "done", "3", "2026-03-01", "true", ...TRAPS]

test.each(TRAPS.filter((name) => name !== "secret"))("%j names no field", (name) => {
  assert.equal(resolveField(name, fields), undefined)
  for (const q of [`${name}:x`, `has:${name}`, `${name}:>1`])
    assert.equal(runView(items, fields, { ...parseState({}, fields), q }).items.length, 0, q)
  assert.equal(
    runView(items, fields, { ...parseState({}, fields), q: `no:${name}` }).items.length,
    3,
  )
})

test("any filter is parsed, written back and matched", () =>
  forAll(
    (random) => (random.chance(0.5) ? filter(random, NAMES, WORDS) : text(random, WORDS, 30)),
    (q) => {
      const query = parseQuery(q)
      parseQuery(stringifyQuery(query))
      for (const item of items) matchQuery(query, item, fields, { today: "2026-03-10" })
    },
    2000,
  ))

const KEYS = [
  "layout",
  "q",
  "sort",
  "group",
  "slice",
  "sliceValue",
  "fields",
  "hide",
  "agg",
  "chart",
  "x",
  "y",
  "start",
  "end",
  "markers",
  "zoom",
  "item",
  "v",
  "view",
  ...TRAPS,
]

test("any query string draws a view, and the same one once written back", () =>
  forAll(
    (random) => {
      const params = new URLSearchParams()
      for (let n = random.int(8); n > 0; n--)
        params.append(
          random.pick(KEYS),
          random.chance(0.5)
            ? random.pick(WORDS)
            : `${random.pick(WORDS)}${random.pick([":", ",", ".", "-"])}${text(random, WORDS, 2)}`,
        )
      return params.toString()
    },
    (search) => {
      const state = parseState(new URLSearchParams(search), fields)
      runView(items, fields, state, { today: "2026-03-10" })
      toRequest(state)
      const written = serializeState(state).toString()
      assert.equal(
        serializeState(parseState(new URLSearchParams(written), fields)).toString(),
        written,
      )
    },
    1000,
  ))

test.each([
  "a".repeat(20_000),
  `title:${"*a".repeat(5000)}*`,
  `${"-".repeat(5000)}x`,
  '"'.repeat(10_000),
  `title:${",".repeat(10_000)}`,
  "OR ".repeat(5000),
])("a filter made to take long does not (%#)", (q) => {
  const long = [{ ...(items[0] as Item), title: "a".repeat(5000) }]
  const start = performance.now()
  runView(long, fields, { ...parseState({}, fields), q })
  assert.ok(performance.now() - start < 2000)
})

test("the same seed draws the same cases", () => {
  assert.equal(filter(draw(7), NAMES, WORDS), filter(draw(7), NAMES, WORDS))
})

test.each(TRAPS)("a column named %j has no limit unless one was given", (column) => {
  assert.equal(limitOf(parseState({ limits: "todo:2" }, fields), column), undefined)
  assert.equal(limitOf(parseState({}, fields), column), undefined)
  assert.equal(limitOf(parseState({ limits: "todo:2" }, fields), "todo"), 2)
})

test("free text is found in one value of a list, not across two", () => {
  const listed = [{ id: 1, title: "a", tags: ["data", "ui"] }]
  const found = (q: string) =>
    runView(listed, defineFields({ title: field.text(), tags: field.text() }), {
      ...parseState({}, fields),
      q,
    }).items.length
  assert.equal(found("ui"), 1)
  for (const q of ['" "', '"data, ui"', '", u"']) assert.equal(found(q), 0, q)
})

test.each([
  ["2026", true],
  ["2026-03", true],
  ["2026-03-31", true],
  ["2026-02-31", false],
  ["2026-13", false],
  ["2026-3-1", false],
  ["soon", false],
])("%j bounds a date: %s", (text, bounds) => {
  assert.equal(isDateBound(text), bounds)
})
