import assert from "node:assert/strict"
import { test } from "vitest"
import {
  aggregate,
  clampState,
  clientCapabilities,
  filterItems,
  groupItems,
  groupLabel,
  resolveView,
  runView,
  sliceItems,
  sliceValues,
  sortItems,
  toRequest,
  uniqueItems,
  type ViewRequest,
} from "./engine"
import { field } from "./fields"
import { defaultState } from "./state"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number(),
  due: field.date(),
}
const items = [
  { id: 1, title: "b", status: "done", points: 3, due: "2026-03-02" },
  { id: 2, title: "a", status: "todo", points: 5, due: "2026-03-01" },
  { id: 3, title: "c", status: "", points: null, due: null },
  { id: 4, title: "d", status: "zzz", points: 2, due: "2026-03-03" },
  { id: 5, title: "e", status: "todo", points: 1, due: "2026-03-01" },
]
const ids = (list: { id?: unknown }[]) => list.map((i) => i.id)

test("filterItems and sliceItems", () => {
  assert.equal(filterItems(items, fields, ""), items)
  assert.deepEqual(ids(filterItems(items, fields, "status:todo")), [2, 5])
  assert.equal(sliceItems(items, fields), items)
  assert.equal(sliceItems(items, fields, "status"), items)
  assert.deepEqual(ids(sliceItems(items, fields, "status", "todo")), [2, 5])
  assert.deepEqual(ids(sliceItems(items, fields, "status", "")), [3])
})

test("a month slices a date field, as pressing a mark of a date axis does", () => {
  const dated = [
    { id: 1, due: "2026-03-01" },
    { id: 2, due: "2026-03-31T10:00:00Z" },
    { id: 3, due: "2026-04-01" },
    { id: 4, due: null },
  ]
  assert.deepEqual(ids(sliceItems(dated, fields, "due", "2026-03")), [1, 2])
  assert.deepEqual(ids(sliceItems(dated, fields, "due", "2026-03-01")), [1])
  assert.deepEqual(ids(sliceItems(dated, fields, "due", "")), [4])
})

test("sortItems sorts by several fields with empty values last", () => {
  assert.equal(sortItems(items, fields, []), items)
  assert.deepEqual(
    ids(sortItems(items, fields, [{ field: "points", dir: "asc" }])),
    [5, 4, 1, 2, 3],
  )
  assert.deepEqual(
    ids(sortItems(items, fields, [{ field: "points", dir: "desc" }])),
    [2, 1, 4, 5, 3],
  )
  assert.deepEqual(
    ids(
      sortItems(items, fields, [
        { field: "due", dir: "asc" },
        { field: "title", dir: "desc" },
      ]),
    ),
    [5, 2, 1, 4, 3],
  )
  assert.deepEqual(
    ids(sortItems(items, fields, [{ field: "status", dir: "asc" }])),
    [2, 5, 1, 4, 3],
  )
  assert.deepEqual(
    ids(
      sortItems(
        [items[2] as Record<string, unknown>, items[0] as Record<string, unknown>],
        fields,
        [{ field: "due", dir: "asc" }],
      ),
    ),
    [1, 3],
  )
  assert.deepEqual(
    ids(sortItems(items, fields, [{ field: "unknown", dir: "asc" }])),
    [1, 2, 3, 4, 5],
  )
})

test("aggregate", () => {
  assert.equal(aggregate(items, { op: "count" }, fields), 5)
  assert.equal(aggregate(items, { op: "sum" }, fields), 5)
  assert.equal(aggregate(items, { op: "sum", field: "points" }, fields), 11)
  assert.equal(aggregate(items, { op: "avg", field: "points" }, fields), 2.75)
  assert.equal(aggregate(items, { op: "min", field: "points" }, fields), 1)
  assert.equal(aggregate(items, { op: "max", field: "points" }, fields), 5)
  assert.equal(aggregate(items, { op: "min", field: "due" }, fields), "2026-03-01")
  assert.equal(aggregate(items, { op: "max", field: "due" }, fields), "2026-03-03")
  assert.equal(aggregate([{ due: null }], { op: "max", field: "due" }, fields), null)
  assert.equal(aggregate(items, { op: "sum", field: "title" }, fields), null)
  assert.equal(aggregate([], { op: "sum", field: "points" }, fields), null)
})

test("groupItems orders select options, then the rest, then empty", () => {
  const groups = groupItems(items, fields, "status", { op: "sum", field: "points" })
  assert.deepEqual(
    groups.map((g) => g.key),
    ["todo", "done", "zzz", ""],
  )
  assert.deepEqual(
    groups.map((g) => g.label),
    ["To do", "done", "zzz", ""],
  )
  assert.deepEqual(
    groups.map((g) => g.aggregate),
    [6, 3, 2, null],
  )
  assert.deepEqual(
    groupItems(items, fields, "points", { op: "count" }).map((g) => g.key),
    ["1", "2", "3", "5", ""],
  )
})

test("sliceValues counts, including empty options", () => {
  const values = sliceValues(
    items.filter((i) => i.status !== "done"),
    fields,
    "status",
  )
  assert.deepEqual(values, [
    { value: "todo", label: "To do", count: 2 },
    { value: "done", label: "done", count: 0 },
    { value: "zzz", label: "zzz", count: 1 },
    { value: "", label: "", count: 1 },
  ])
  assert.deepEqual(sliceValues(items, fields, "title").length, 5)
  assert.deepEqual(sliceValues([], fields, "ghost"), [])
})

test("runView chains filter, slice, sort and group", () => {
  const state = {
    ...defaultState(),
    q: "-title:c",
    slice: "status",
    sliceValue: "todo",
    sort: [{ field: "title", dir: "desc" as const }],
    group: "status",
  }
  const result = runView(items, fields, state)
  assert.deepEqual(ids(result.items), [5, 2])
  assert.equal(result.filtered.length, 4)
  assert.equal(result.total, 2)
  assert.deepEqual(
    result.groups?.map((g) => g.key),
    ["todo"],
  )
  assert.equal(runView(items, fields, defaultState()).groups, null)
})

test("clampState trims to the capabilities", () => {
  const state = {
    ...defaultState(),
    sort: [
      { field: "a", dir: "asc" as const },
      { field: "b", dir: "asc" as const },
    ],
    aggregate: { op: "sum" as const, field: "points" },
    group: "status",
    slice: "status",
    sliceValue: "x",
  }
  assert.equal(clampState(state, clientCapabilities).sort.length, 2)
  const limited = clampState(state, { maxSortFields: 1, aggregates: ["count"], group: false })
  assert.equal(limited.sort.length, 1)
  assert.deepEqual(limited.aggregate, { op: "count" })
  assert.equal(limited.group, undefined)
  assert.equal(limited.slice, undefined)
})

test("toRequest and resolveView with arrays and servers", async () => {
  const request = toRequest({
    ...defaultState(),
    q: "a:1",
    group: "status",
    slice: "status",
    sliceValue: "todo",
  })
  assert.equal(request.group, "status")
  assert.deepEqual(request.slice, { field: "status", value: "todo" })
  assert.equal(request.query.groups.length, 1)
  assert.equal("group" in toRequest(defaultState()), false)
  assert.equal("slice" in toRequest({ ...defaultState(), slice: "status" }), false)

  const local = await resolveView(items, fields, { ...defaultState(), q: "status:todo" })
  assert.equal(local.total, 2)

  let received: ViewRequest | undefined
  const server = {
    query: async (r: ViewRequest) => {
      received = r
      return { items: items.slice(0, 2), total: 40 }
    },
  }
  const remote = await resolveView(server, fields, { ...defaultState(), group: "status" })
  assert.equal(remote.total, 40)
  assert.equal(remote.groups?.length, 2)
  assert.equal(received?.group, "status")
  const noGroup = await resolveView(
    { ...server, capabilities: { maxSortFields: 1, aggregates: ["count"], group: false } },
    fields,
    {
      ...defaultState(),
      group: "status",
      sort: [
        { field: "a", dir: "asc" },
        { field: "b", dir: "asc" },
      ],
    },
  )
  assert.equal(noGroup.groups, null)
  assert.equal(received?.sort.length, 1)
  assert.equal((await resolveView(server, fields, defaultState())).groups, null)
})

test("groupLabel", () => {
  assert.equal(groupLabel(fields, "status", "", "No value"), "No value")
  assert.equal(groupLabel(fields, "status", "todo", "No value"), "To do")
  assert.equal(groupLabel(fields, "title", "x", "No value"), "x")
})

test("an id is one item: the last value given, at the first place", () => {
  const fields = { title: field.text() }
  const twice = [
    { id: 1, title: "old" },
    { id: 2, title: "two" },
    { id: 1, title: "new" },
  ]
  const result = runView(twice, fields, defaultState())
  assert.deepEqual(result.items, [
    { id: 1, title: "new" },
    { id: 2, title: "two" },
  ])
  assert.equal(result.total, 2)
  // Without a double, the items are those given, not a copy.
  const once = twice.slice(1)
  assert.equal(uniqueItems(once), once)
})
