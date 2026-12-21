import assert from "node:assert/strict"
import { expect, test } from "vitest"
import { field } from "./fields.ts"
import {
  matchQuery,
  parseQuery,
  resolveRelativeDate,
  stringifyQuery,
  tokenizeQuery,
} from "./query.ts"

const fields = {
  title: field.text(),
  status: field.select([
    { value: "Todo" },
    { value: "In progress" },
    { value: "Done", label: "Terminé" },
  ]),
  points: field.number(),
  due: field.date(),
  done: field.boolean(),
}
const items = [
  { id: 1, title: "Login page", status: "Todo", points: 3, due: "2026-03-10", done: false },
  {
    id: 2,
    title: "Fix cart bug",
    status: "In progress",
    points: 8,
    due: "2026-03-20",
    done: false,
  },
  { id: 3, title: "Docs", status: "Done", points: 1, due: "2026-02-01", done: true },
  { id: 4, title: "Empty", status: "", points: null, due: null, done: false },
]
const ids = (q: string, today = "2026-03-15"): number[] =>
  items.filter((i) => matchQuery(parseQuery(q), i, fields, { today })).map((i) => i.id)

test("tokenizeQuery keeps quoted values together", () => {
  assert.deepEqual(tokenizeQuery('a:b  status:"In progress" -x "two words"'), [
    "a:b",
    'status:"In progress"',
    "-x",
    '"two words"',
  ])
  assert.deepEqual(tokenizeQuery("   "), [])
})

test("parseQuery builds OR of AND groups", () => {
  assert.deepEqual(
    parseQuery("a:1 AND b:2 OR -c:3").groups.map((g) => g.length),
    [2, 1],
  )
  assert.deepEqual(parseQuery("").groups, [])
  assert.deepEqual(parseQuery("OR OR a:1 OR").groups.length, 1)
})

test("parseQuery reads every operator", () => {
  const c = (q: string) => parseQuery(q).groups[0]?.[0]
  assert.deepEqual(c("p:>=3"), {
    type: "field",
    field: "p",
    op: "gte",
    values: ["3"],
    negate: false,
  })
  assert.equal((c("p:<=3") as { op: string }).op, "lte")
  assert.equal((c("p:>3") as { op: string }).op, "gt")
  assert.equal((c("p:<3") as { op: string }).op, "lt")
  assert.deepEqual(c("p:1..5"), {
    type: "field",
    field: "p",
    op: "range",
    values: ["1", "5"],
    negate: false,
  })
  assert.equal((c("p:3..") as { op: string }).op, "gte")
  assert.equal((c("p:..3") as { op: string }).op, "lte")
  assert.equal((c("p:..") as { op: string }).op, "eq")
  assert.deepEqual((c('s:a,"b c"') as { values: string[] }).values, ["a", "b c"])
  assert.deepEqual(c("has:due"), {
    type: "field",
    field: "due",
    op: "set",
    values: [],
    negate: false,
  })
  assert.equal((c("no:due") as { negate: boolean }).negate, true)
  assert.equal((c("-no:due") as { negate: boolean }).negate, false)
  assert.deepEqual(parseQuery("-").groups, [])
  assert.deepEqual(c(":x"), { type: "text", text: ":x", negate: false })
  assert.deepEqual(c('"a:b"'), { type: "text", text: "a:b", negate: false })
  assert.deepEqual(c("-word"), { type: "text", text: "word", negate: true })
  assert.deepEqual(c("p:>=3,4"), {
    type: "field",
    field: "p",
    op: "eq",
    values: [">=3", "4"],
    negate: false,
  })
})

test("stringifyQuery round-trips", () => {
  for (const q of [
    "",
    "login",
    '-"two words"',
    'status:"In progress",Todo',
    "points:1..5",
    "points:>=3 -due:<2026-01-01 points:<=9",
    "points:>3 points:<9",
    "has:due no:due",
    "a:1 b:2 OR c:3",
  ]) {
    assert.equal(stringifyQuery(parseQuery(q)), q)
  }
  assert.equal(stringifyQuery(parseQuery("a:1 AND b:2")), "a:1 b:2")
  assert.equal(
    stringifyQuery({
      groups: [[{ type: "field", field: "a", op: "gt", values: [], negate: false }]],
    }),
    "a:>",
  )
  assert.equal(
    stringifyQuery({
      groups: [[{ type: "field", field: "a", op: "range", values: [], negate: false }]],
    }),
    "a:..",
  )
})

test("resolveRelativeDate handles @today", () => {
  assert.equal(resolveRelativeDate("@today", "2026-03-15"), "2026-03-15")
  assert.equal(resolveRelativeDate("@today+20", "2026-03-15"), "2026-04-04")
  assert.equal(resolveRelativeDate("@today-15", "2026-03-15"), "2026-02-28")
  assert.equal(resolveRelativeDate("2026-01-01", "2026-03-15"), "2026-01-01")
})

test("matchQuery filters by field type", () => {
  assert.deepEqual(ids(""), [1, 2, 3, 4])
  // As on GitHub, a text field is matched whole, or with *.
  assert.deepEqual(ids("title:cart"), [])
  assert.deepEqual(ids("title:*cart*"), [2])
  assert.deepEqual(ids('status:"in progress"'), [2])
  assert.deepEqual(ids("status:Terminé"), [3])
  assert.deepEqual(ids("status:todo,done"), [1, 3])
  assert.deepEqual(ids("points:3"), [1])
  assert.deepEqual(ids("points:2..8"), [1, 2])
  assert.deepEqual(ids("points:>=3"), [1, 2])
  assert.deepEqual(ids("points:<3"), [3])
  assert.deepEqual(ids("points:>3"), [2])
  assert.deepEqual(ids("points:<=3"), [1, 3])
  assert.deepEqual(ids("done:true"), [3])
  assert.deepEqual(ids("due:<@today"), [1, 3])
  assert.deepEqual(ids("due:@today+5"), [2])
  assert.deepEqual(
    ids("due:>=@today-30 due:<=@today+10"),
    [1, 2, 3].filter((i) => i !== 3),
  )
  assert.deepEqual(ids("status:>Todo"), [2, 3])
  assert.deepEqual(ids("unknown:zz"), [])
  assert.deepEqual(ids("unknown:zz -unknown:zz"), [])
})

test("matchQuery handles OR, exclusion, text and presence", () => {
  assert.deepEqual(ids("status:Todo OR status:Done"), [1, 3])
  assert.deepEqual(ids("-status:Todo"), [2, 3, 4])
  assert.deepEqual(ids("-points:>2"), [3, 4])
  assert.deepEqual(ids("login"), [1])
  // General text reads titles and text fields, not options.
  assert.deepEqual(ids("terminé"), [])
  assert.deepEqual(ids("-login title:page"), [])
  assert.deepEqual(ids("has:due"), [1, 2, 3])
  assert.deepEqual(ids("no:due"), [4])
  assert.deepEqual(ids("done:x"), [])
})

test("matchQuery defaults today to the current day", () => {
  const today = new Date().toISOString().slice(0, 10)
  assert.equal(matchQuery(parseQuery("due:@today"), { due: today }, fields), true)
})

const fieldsOf = { title: field.text({ label: "Title" }) }
const holds = (q: string, title: string): boolean =>
  matchQuery(parseQuery(q), { id: 1, title }, fieldsOf)

test.each([
  ["title:a*a", "a", false],
  ["title:a*a", "aa", true],
  ["title:a**c", "abc", true],
  ["title:*b*", "abc", true],
  ["title:*", "", false],
  ["title:a*c*", "abdc", true],
  ["title:a*x*c", "abc", false],
  ["lo*n", "login page", true],
  ["lo*page", "login page", false],
  ["*gin", "login", true],
  ["log*", "catalog", false],
  ['"go to*ge"', "go to page", false],
  ['"go to *ge"', "go to page", true],
  ['"a b*c"', "a bx a bc", true],
  ["été*s", "Les Étés", true],
])("%s on %j is %s", (q, title, held) => {
  expect(holds(q, title)).toBe(held)
})

// A regular expression with several wildcards takes seconds on a repetitive text.
test("many wildcards are matched at once", { timeout: 2000 }, () => {
  const long = "e".repeat(20_000)
  expect(holds("title:*e*e*e*e*e*e*~", long)).toBe(false)
  expect(holds("e*e*e*e*e*e*~", long)).toBe(false)
})

test("a date too far to be written is left as it is", () => {
  assert.equal(resolveRelativeDate("@today+99999999y", "2026-03-10"), "@today+99999999y")
  assert.equal(resolveRelativeDate("@today-3000y", "2026-03-10"), "@today-3000y")
})
