// The filters of GitHub Projects, as its documentation describes them:
// https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects
import assert from "node:assert/strict"
import { test } from "vitest"
import { field } from "./fields.ts"
import {
  filterValues,
  matchQuery,
  parseQuery,
  setFilterValues,
  toggleFilter,
  tokenizeQuery,
} from "./query.ts"
import { defaultState, parseState, serializeState } from "./state.ts"
import { viewParams } from "./store.ts"

const fields = {
  title: field.text({ label: "Title" }),
  note: field.text(),
  assignees: field.text(),
  label: field.select([{ value: "bug" }, { value: "support" }, { value: "tech support" }]),
  priority: field.number({ label: "Story priority" }),
  date: field.date(),
  updated: field.date(),
  done: field.boolean(),
  iteration: field.select([
    { value: "i1", label: "Iteration 1", start: "2026-03-01", end: "2026-03-07" },
    { value: "i2", label: "Iteration 2", start: "2026-03-08", end: "2026-03-14" },
    { value: "i3", label: "Iteration 3", start: "2026-03-15", end: "2026-03-21" },
  ]),
}
const items = [
  {
    id: 1,
    title: "Full text document search",
    note: "complete",
    assignees: ["octocat", "stevecat"],
    label: "bug",
    priority: 1,
    date: "2026-03-10",
    updated: "2026-03-10",
    done: true,
    iteration: "i1",
  },
  {
    id: 2,
    title: "API rendering",
    note: "completely",
    assignees: ["octocat"],
    label: "tech support",
    priority: 2,
    date: "2026-03-17",
    updated: "2026-03-01",
    done: false,
    iteration: "i2",
  },
  { id: 3, title: "Bug fix", assignees: [], label: "support", priority: 3, iteration: "i3" },
  { id: 4, title: "Nothing", assignees: null, label: "" },
]
const ids = (q: string): number[] =>
  items
    .filter((i) => matchQuery(parseQuery(q), i, fields, { today: "2026-03-10", me: "stevecat" }))
    .map((i) => i.id)

test("several values of a field: a comma is OR, a repeated qualifier is AND", () => {
  assert.deepEqual(ids("assignees:octocat,stevecat"), [1, 2])
  assert.deepEqual(ids("assignees:octocat assignees:stevecat"), [1])
  assert.deepEqual(ids("label:bug,support"), [1, 3])
  assert.deepEqual(ids("-assignees:stevecat"), [2, 3, 4])
})

test("has and no, and their negation", () => {
  assert.deepEqual(ids("has:assignees"), [1, 2])
  assert.deepEqual(ids("no:assignees"), [3, 4])
  assert.deepEqual(ids("-no:assignees"), [1, 2])
})

test("a field is named by its key or its label, in any case", () => {
  assert.deepEqual(ids("story-priority:1"), [1])
  assert.deepEqual(ids("PRIORITY:1"), [1])
  assert.deepEqual(ids("no:Story-Priority"), [4])
  assert.deepEqual(ids("Label:BUG"), [1])
})

test("a text field matches the whole value, or a pattern with *", () => {
  assert.deepEqual(ids("note:complete"), [1])
  assert.deepEqual(ids('title:"api rendering"'), [2])
  assert.deepEqual(ids("title:'API rendering'"), [2])
  assert.deepEqual(ids("title:API"), [])
  assert.deepEqual(ids("title:API*"), [2])
  assert.deepEqual(ids("label:*support"), [2, 3])
  assert.deepEqual(ids("label:*por*"), [2, 3])
})

test("general text matches the start of words, in text fields only", () => {
  for (const q of ["doc", "full", "search", '"text doc"']) assert.deepEqual(ids(q), [1], q)
  for (const q of ["cument", "ext", "arch", "support"]) assert.deepEqual(ids(q), [], q)
  assert.deepEqual(ids("label:bug search"), [1])
  assert.deepEqual(ids("rend*"), [2])
})

test("a dash alone, still being typed, filters nothing", () => {
  assert.deepEqual(ids("-"), [1, 2, 3, 4])
  assert.deepEqual(ids("label:bug -"), [1])
})

test("an apostrophe inside a word is not a quote", () => {
  assert.deepEqual(tokenizeQuery("l'API title:'a b'"), ["l'API", "title:'a b'"])
})

test("comparisons and ranges, * standing for no limit", () => {
  assert.deepEqual(ids("priority:>1"), [2, 3])
  assert.deepEqual(ids("priority:1..2"), [1, 2])
  assert.deepEqual(ids("priority:*..2"), [1, 2])
  assert.deepEqual(ids("priority:2..*"), [2, 3])
  assert.deepEqual(ids('iteration:<"Iteration 2"'), [1])
  assert.deepEqual(ids('iteration:"Iteration 1..Iteration 2"'), [1, 2])
  assert.deepEqual(ids("done:yes"), [1])
  assert.deepEqual(ids("done:no"), [2])
})

test("@me, @today with units, and the age of the last update", () => {
  assert.deepEqual(ids("assignees:@me"), [1])
  assert.deepEqual(ids("-assignees:@me"), [2, 3, 4])
  assert.deepEqual(ids("date:@today"), [1])
  assert.deepEqual(ids("date:@today+1w"), [2])
  assert.deepEqual(ids("date:@today..@today+7"), [1, 2])
  assert.deepEqual(ids("updated:>@today-1m"), [1, 2])
  assert.deepEqual(ids("updated:<@today-1y"), [])
  assert.deepEqual(ids("last-updated:5days"), [2])
  assert.deepEqual(ids("updated:5days"), [2])
  assert.deepEqual(ids("updated:1day"), [2])
  assert.deepEqual(ids("last-updated:soon"), [])
})

test("@previous, @current and @next find an iteration from its dates", () => {
  assert.deepEqual(ids("iteration:@current"), [2])
  assert.deepEqual(ids("iteration:@previous"), [1])
  assert.deepEqual(ids("iteration:@next"), [3])
  assert.deepEqual(ids("iteration:@current..@current+1"), [2, 3])
  assert.deepEqual(ids("iteration:<@current"), [1])
  assert.deepEqual(ids("iteration:@current+5"), [])
  assert.deepEqual(ids("priority:@current"), [])
})

test("pressing a value adds its filter, and pressing it again removes it", () => {
  assert.equal(toggleFilter("", "label", "bug"), "label:bug")
  assert.equal(toggleFilter("login", "label", "tech support"), 'login label:"tech support"')
  assert.equal(toggleFilter('login label:"tech support"', "label", "tech support"), "login")
  assert.equal(toggleFilter("-label:bug", "label", "bug"), "-label:bug label:bug")
})

test("an iteration without an end lasts a day, and @current can be counted back", () => {
  const dated = {
    sprint: field.select([
      { value: "a", start: "2026-03-09" },
      { value: "b", start: "2026-03-10" },
    ]),
  }
  const at = (q: string, sprint: string) =>
    matchQuery(parseQuery(q), { id: 1, sprint }, dated, { today: "2026-03-10" })
  assert.equal(at("sprint:@current", "b"), true)
  assert.equal(at("sprint:@current-1", "a"), true)
})

test("what is missing matches nothing", () => {
  const bare = {
    title: field.text(),
    sprint: field.select([]),
    plain: { type: "select" as const },
    updated: field.date(),
    done: field.boolean(),
  }
  const match = (q: string) =>
    matchQuery(parseQuery(q), { id: 1, title: "x", sprint: "a", plain: "a" }, bare)
  assert.equal(match("sprint:@current"), false)
  assert.equal(match("plain:@next"), false)
  assert.equal(match("last-updated:5days"), false)
  assert.equal(match("last-updated:"), false)
  assert.equal(match("done:maybe"), false)
  assert.equal(match("assignee:@me"), false)
  assert.equal(matchQuery(parseQuery("title:@me"), { id: 1, title: "@me" }, bare), true)
})

test("the values chosen for a field are one qualifier, read back and replaced", () => {
  const q = 'login status:"In progress",Done -status:Todo points:3'
  assert.deepEqual(filterValues(q, "status"), ["In progress", "Done"])
  assert.equal(setFilterValues(q, "status", ["Todo"]), "login -status:Todo points:3 status:Todo")
  assert.equal(setFilterValues(q, "status", []), "login -status:Todo points:3")
  assert.equal(setFilterValues("", "status", ["In progress", "Done"]), 'status:"In progress",Done')
  assert.deepEqual(filterValues("status:>Todo", "status"), [])
  assert.equal(setFilterValues("a OR b", "status", []), "a OR b")
})

test("closed groups are in the URL, whatever their keys hold", () => {
  const fields = { tag: field.text({ label: "Tag" }) }
  const state = { ...defaultState(), group: "tag", closed: ["", "a,b", "50%"] }
  assert.deepEqual(parseState(serializeState(state), fields).closed, ["", "a,b", "50%"])
  assert.equal(parseState(new URLSearchParams(), fields).closed, undefined)
  assert.equal(viewParams(state), viewParams({ ...state, closed: undefined }))
})
