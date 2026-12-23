/**
 * The adapter against a real SQLite database. Its reference is the browser's own engine: the same
 * filter and order must give the same items.
 */
import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"
import { z } from "zod"
import { buildChartModel } from "../model/chart"
import {
  aggregate as aggregateOf,
  heldRequest,
  runView,
  serverResult,
  toRequest,
  type ViewResponse,
} from "../model/engine"
import type { Item } from "../model/fields"
import { parseQuery } from "../model/query"
import { buildRoadmap, roadmapDates } from "../model/roadmap"
import {
  CHART_TYPES,
  type ChartConfig,
  defaultState,
  resolveChart,
  type ViewState,
} from "../model/state"
import { db, dialect } from "../test/database"
import { describe } from "./columns"
import { createPrismaSource, RequestError } from "./source"
import { orderByOf, queryWhere } from "./where"

const TODAY = "2026-03-10"
const day = z.date().nullable()

const schema = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["todo", "doing", "done"]),
  priority: z.enum(["p0", "p1", "p2"]).nullable(),
  estimate: z.number().nullable(),
  due: day,
  planned: z.iso.date().nullable(),
  urgent: z.boolean(),
  assignee: z.string().nullable(),
  labels: z.array(z.string()),
})

const source = createPrismaSource<{ me?: string; most?: number }>({
  ...dialect,
  model: db.issue,
  schema,
  scope: ({ most }) => (most ? { id: { lte: most } } : {}),
  columns: { assignee: "assignee.name", labels: "labels.name" },
  fields: { status: { label: "Status" }, assignee: { label: "Assigned to" } },
  me: ({ me }) => me,
  today: () => TODAY,
})

const PEOPLE = ["Zoé", "Ana", "Marc"]
// title, status, priority, estimate, due, planned, urgent, assignee, labels
const ROWS = [
  ["Login page", "todo", "p1", 3, "2026-03-01", "2026-03-01", false, "Zoé", ["ui"]],
  ["Cart totals", "done", null, null, null, null, true, "Ana", []],
  ["Checkout (mobile)", "doing", "p0", 5, "2026-04-02", "2026-04-02", false, null, ["ui", "pay"]],
  ["100% done_now", "done", null, 1, null, null, false, "Zoé", ["pay"]],
  ["login", "todo", "p1", null, "2026-03-10", "2026-03-10", true, null, []],
  ["Search-box", "doing", "p2", 8, "2026-03-09", "2026-03-09", false, "Marc", ["ui"]],
  ["Export CSV", "todo", "p2", 2, "2025-12-31", "2025-12-31", false, "Ana", ["data"]],
  ["Dark mode", "done", "p0", 5, "2026-01-15", null, false, "Marc", ["ui", "data"]],
  ["Signup", "todo", null, 13, "2026-05-20", "2026-05-20", true, "Zoé", []],
  ["Payments API", "doing", "p1", 8, null, "2026-03-31", false, "Ana", ["pay", "data"]],
  ["Emails", "todo", "p0", null, "2026-02-28", "2026-02-28", false, null, ["data"]],
  ["Audit log", "done", "p2", 3, "2026-03-11", "2026-03-11", false, "Marc", []],
] as const

const items: Item[] = ROWS.map(
  ([title, status, priority, estimate, due, planned, urgent, assignee, labels], index) => ({
    id: index + 1,
    title,
    status,
    priority,
    estimate,
    due,
    planned,
    urgent,
    assignee,
    labels: [...labels].sort(),
  }),
)

beforeAll(async () => {
  await db.issue.deleteMany()
  await db.label.deleteMany()
  await db.user.deleteMany()
  for (const name of PEOPLE) await db.user.create({ data: { name } })
  for (const item of items) {
    const { assignee, labels, due, ...plain } = item as Record<string, unknown>
    await db.issue.create({
      data: {
        ...(plain as { id: number; title: string; status: string }),
        due: due ? new Date(due as string) : null,
        ...(assignee ? { assignee: { connect: { name: assignee as string } } } : {}),
        labels: {
          connectOrCreate: (labels as string[]).map((name) => ({
            where: { name },
            create: { name },
          })),
        },
      },
    })
  }
})
afterAll(() => db.$disconnect())

const state = (more: Partial<ViewState> = {}): ViewState => ({ ...defaultState(), ...more })

/** Every page of a view, followed to the end. */
async function all(view: ViewState, context: { me?: string; most?: number } = {}, limit = 3) {
  const found: Item[] = []
  let cursor: string | undefined
  let pages = 0
  do {
    const answer = await source.query(
      { ...toRequest(view), limit, ...(cursor ? { cursor } : {}) },
      context,
    )
    found.push(...answer.items)
    assert.ok(answer.items.length <= limit)
    cursor = answer.next
    assert.ok(++pages < 40, "the pages don't end")
  } while (cursor)
  return found
}

/** What the browser shows for the same view, group by group. */
function expected(view: ViewState, context: { me?: string } = {}): number[] {
  const result = runView(items, source.fields, view, { today: TODAY, ...context })
  const list = result.groups ? result.groups.flatMap((g) => g.items) : result.items
  return list.map((i) => i.id as number)
}

const QUERIES = [
  "",
  "login",
  "LOG",
  "page",
  "box",
  "mobile",
  "-login",
  "0%",
  "done_now",
  "-100%",
  "lo*n",
  "title:login",
  "title:*log*",
  "title:l*n",
  "-title:login",
  "title:100*_*",
  "status:todo",
  "status:To*",
  "status:nope",
  "-status:done",
  "status:todo,done",
  "priority:p1",
  "-priority:p1",
  "has:priority",
  "no:priority",
  "priority:>p0",
  "priority:p0..p1",
  "estimate:3",
  "estimate:>3",
  "estimate:>=5",
  "estimate:<3",
  "estimate:<=3",
  "estimate:2..5",
  "-estimate:5",
  "estimate:x",
  "estimate:>x",
  "estimate:<=x",
  "-estimate:>=x",
  "estimate:x..5",
  '" "',
  '-" page"',
  "assignee:**",
  "-assignee:*",
  "due:**",
  "due:2026-03-*",
  "-planned:*-03-*",
  "title:log*gin",
  "assignee:An*na",
  "labels:p*y",
  "labels:d*i",
  "labels:data..pay",
  "labels:pay..ui",
  "-labels:pay..pay",
  "due:<nope",
  "planned:<nope",
  "planned:-1.5..Zoé",
  "due:>2026-02-31",
  "planned:<=2026-02-31",
  "-estimate:x",
  "-due:nope",
  "no:estimate",
  "due:2026-03-10",
  "due:>2026-03-01",
  "due:>=2026-03-01",
  "due:<2026-03-01",
  "due:<=2026-03-01",
  "due:2026-03-01..2026-03-31",
  "due:>2026-03",
  "due:<=2026-03",
  "due:2026-03",
  "due:nope",
  "due:>2026-13-01",
  "-due:2026-03-10",
  "due:@today",
  "due:<@today",
  "due:5days",
  "no:due",
  "planned:2026-03-10",
  "planned:>2026-03",
  "planned:2026-03-01..2026-03-31",
  "urgent:true",
  "urgent:no",
  "-urgent:yes",
  "urgent:maybe",
  "assignee:Zoé",
  "-assignee:Ana",
  "assigned-to:Marc",
  "assignee:@me",
  "assignee:*a*",
  "has:assignee",
  "no:assignee",
  "assignee:>Ana",
  "labels:ui",
  "-labels:ui",
  "labels:ui,pay",
  "has:labels",
  "no:labels",
  "has:title",
  "no:title",
  "title:Login",
  "title:LOGIN",
  "-title:Login",
  "title:LOGIN,cart*",
  "title:LOG*",
  "labels:UI",
  "-labels:Ui",
  "assignee:ana",
  "assignee:ZOÉ",
  "assignee:zo*É",
  "ZOÉ",
  "-ZOÉ",
  "assignee:@me,MARC",
  "title:>login*_",
  "-title:*",
  "title:*",
  "has:urgent",
  "no:urgent",
  "last-updated:2026-03-10",
  "unknown:x",
  "-unknown:x",
  "has:unknown",
  "no:unknown",
  "status:todo priority:p1",
  "status:done OR urgent:true",
  "status:done OR log -urgent:true",
]

test.each(QUERIES)("filter %j keeps what the browser keeps", async (q) => {
  const view = state({ q })
  const context = { me: "Ana" }
  assert.deepEqual(
    (await all(view, context)).map((i) => i.id),
    expected(view, context),
  )
})

const SORTS: Partial<ViewState>[] = [
  ...["title", "status", "priority", "estimate", "due", "planned", "urgent", "assignee"].flatMap(
    (field) => [
      { sort: [{ field, dir: "asc" as const }] },
      { sort: [{ field, dir: "desc" as const }] },
    ],
  ),
  {
    sort: [
      { field: "status", dir: "asc" },
      { field: "estimate", dir: "desc" },
    ],
  },
  {
    sort: [
      { field: "assignee", dir: "asc" },
      { field: "due", dir: "asc" },
    ],
  },
  { sort: [{ field: "labels", dir: "asc" }] },
  { group: "status" },
  { group: "priority", sort: [{ field: "title", dir: "desc" }] },
  { group: "assignee", sort: [{ field: "estimate", dir: "asc" }] },
  { group: "urgent", sort: [{ field: "priority", dir: "asc" }] },
  { group: "due" },
  { group: "estimate", sort: [{ field: "title", dir: "asc" }] },
]

test.each(SORTS)("order %j is the browser's, page after page", async (more) => {
  const view = state(more)
  const served = (await all(view)).map((i) => i.id as number)
  // A list can't be sorted on: the order is then that of the ids.
  const reference = more.sort?.[0]?.field === "labels" ? items.map((i) => i.id) : expected(view)
  assert.deepEqual(served, reference)
})

test("the view is told it can't sort on a list", () => {
  assert.equal(source.fields.labels?.sortable, false)
  assert.equal(source.fields.title?.sortable, undefined)
})

test("items are what the schema names, dates as days", async () => {
  const [first] = await all(state())
  assert.deepEqual(first, items[0])
})

test("an answer counts over every item, not the page sent", async () => {
  const view = state({ group: "status", aggregate: { op: "sum", field: "estimate" } })
  const answer = await source.query({ ...toRequest(view), limit: 2 }, {})
  const browser = runView(items, source.fields, view, { today: TODAY })
  assert.equal(answer.total, 12)
  assert.equal(answer.items.length, 2)
  assert.deepEqual(
    answer.groups?.map((g) => [g.key, g.count, g.aggregate]),
    browser.groups?.map((g) => [g.key, g.items.length, g.aggregate]),
  )
  assert.deepEqual(answer.groups?.[0]?.spread, {
    field: "priority",
    counts: [
      { value: "p0", count: 1 },
      { value: "p1", count: 2 },
      { value: "p2", count: 1 },
      { value: "", count: 1 },
    ],
  })
})

test.each(["assignee", "urgent", "due", "priority"])(
  "groups by %s count as the browser does",
  async (group) => {
    const view = state({ group })
    const answer = await source.query(toRequest(view), {})
    const browser = runView(items, source.fields, view, { today: TODAY })
    assert.deepEqual(
      answer.groups?.map((g) => [g.key, g.count]),
      browser.groups?.map((g) => [g.key, g.items.length]),
    )
  },
)

test("slices are counted whatever the one chosen", async () => {
  const view = state({ slice: "priority", sliceValue: "p1", q: "-status:done" })
  const answer = await source.query(toRequest(view), {})
  assert.deepEqual(
    answer.items.map((i) => i.id),
    expected(view),
  )
  assert.equal(answer.total, 3)
  assert.deepEqual(answer.slices, [
    { value: "p0", count: 2 },
    { value: "p1", count: 3 },
    { value: "p2", count: 2 },
    { value: "", count: 1 },
  ])
  const many = await source.query(toRequest(state({ slice: "labels" })), {})
  assert.deepEqual(Object.fromEntries((many.slices ?? []).map((s) => [s.value, s.count])), {
    ui: 4,
    pay: 3,
    data: 4,
    "": 4,
  })
})

test.each([
  ["priority", ""],
  ["priority", "p0"],
  ["estimate", "3"],
  ["estimate", "x"],
  ["urgent", "true"],
  ["assignee", "Ana"],
  ["assignee", ""],
  ["labels", "pay"],
  ["labels", ""],
  ["title", ""],
  ["due", "2026-03-01"],
  ["due", "2026-03"],
  ["due", "2026-Q1"],
  ["due", "2026-W10"],
  ["due", "2026"],
  ["due", ""],
  ["secret", ""],
  ["planned", "2026-03"],
])("the slice %s = %j holds what the browser holds", async (field, value) => {
  const view = state({ slice: field, sliceValue: value })
  const served = (await all(view)).map((i) => i.id)
  // The browser's slice of a list compares the whole of it: the server takes the items holding one.
  if (field === "labels")
    assert.deepEqual(
      served,
      items
        .filter((i) => {
          const list = i.labels as string[]
          return value ? list.includes(value) : list.length === 0
        })
        .map((i) => i.id),
    )
  else assert.deepEqual(served, expected(view))
})

test("a slice of nothing the source knows is empty", async () => {
  for (const [field, value] of [
    ["secret", "x"],
    ["due", "2026-W99"],
    ["due", "abcd-Q1"],
  ]) {
    const answer = await source.query({ slice: { field, value } }, {})
    assert.equal(answer.total, 0, `${field}=${value}`)
  }
})

test("a board asks for its numbers, then for each column on its own", async () => {
  const view = state({
    layout: "board",
    group: "priority",
    aggregate: { op: "sum", field: "estimate" },
  })
  const numbers = await source.query({ ...toRequest(view), limit: 0, columnsBy: "status" }, {})
  assert.deepEqual(numbers.items, [])
  assert.equal(numbers.next, undefined)
  assert.equal(numbers.total, 12)
  const browser = runView(
    items,
    source.fields,
    state({ group: "status", aggregate: view.aggregate }),
    {
      today: TODAY,
    },
  )
  assert.deepEqual(
    numbers.columns,
    browser.groups?.map((g) => ({ key: g.key, count: g.items.length, aggregate: g.aggregate })),
  )

  const column = { ...toRequest(view), only: { field: "status", value: "todo" }, itemsOnly: true }
  const first = await source.query({ ...column, limit: 4 }, {})
  const rest = await source.query({ ...column, cursor: first.next }, {})
  assert.equal(first.total, 5)
  assert.equal(first.groups, undefined)
  // Lane by lane, as the board shows them.
  assert.deepEqual(
    [...first.items, ...rest.items].map((i) => i.id),
    expected(state({ group: "priority", q: "status:todo" })),
  )
})

test("a list is no column", async () => {
  const answer = await source.query({ columnsBy: "labels", limit: 0 }, {})
  assert.equal(answer.columns, undefined)
})

test("the scope holds for the items, the counts and the slices", async () => {
  const view = state({ group: "status", slice: "priority", q: "-0%" })
  const answer = await source.query(toRequest(view), { most: 3 })
  assert.equal(answer.total, 3)
  assert.equal(
    answer.groups?.reduce((sum, g) => sum + g.count, 0),
    3,
  )
  assert.equal(
    answer.slices?.reduce((sum, s) => sum + s.count, 0),
    3,
  )
})

test("an item that leaves the filter between two pages costs no other", async () => {
  const view = state({ q: "status:todo" })
  const first = await source.query({ ...toRequest(view), limit: 2 }, {})
  const last = first.items.at(-1)?.id as number
  await db.issue.update({ where: { id: last }, data: { status: "done" } })
  const rest = await source.query({ ...toRequest(view), limit: 20, cursor: first.next }, {})
  await db.issue.update({ where: { id: last }, data: { status: "todo" } })
  assert.deepEqual(
    [...first.items, ...rest.items].map((i) => i.id),
    expected(view),
  )
})

test("what is not a request is refused, and a page has a most", async () => {
  for (const request of [null, { limit: -1 }, { sort: [{ field: "title" }] }, { cursor: "%%" }])
    await assert.rejects(() => source.query(request, {}), RequestError, JSON.stringify(request))
  const small = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema: z.object({ id: z.number(), title: z.string() }),
    scope: () => ({}),
    maxLimit: 4,
  })
  const answer = await small.query({ limit: 100 }, undefined)
  assert.equal(answer.items.length, 4)
  // Only what the schema names leaves.
  assert.deepEqual(Object.keys(answer.items[0] as Item), ["id", "title"])
  assert.equal((await small.query({ q: "status:done" }, undefined)).total, 0)
  assert.equal(
    (
      await small.query(
        {
          sort: [{ field: "secret", dir: "asc" }],
          group: "secret",
          sliceBy: "secret",
          aggregate: { op: "sum", field: "secret" },
        },
        undefined,
      )
    ).total,
    12,
  )
})

test("without anyone to be, @me is only a word", async () => {
  assert.equal((await source.query({ q: "assignee:@me" }, {})).total, 0)
  const anonymous = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema: z.object({ id: z.number(), title: z.string() }),
    scope: () => ({}),
  })
  assert.equal((await anonymous.query({ q: "title:@me" }, undefined)).total, 0)
})

test("a relation every item has can't be empty, and no other choice means no spread", async () => {
  const assigned = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema: z.object({ id: z.number(), title: z.string(), assignee: z.string() }),
    columns: { assignee: "assignee.name" },
    scope: () => ({ assigneeId: { not: null } }),
  })
  assert.equal((await assigned.query({ q: "no:assignee" }, undefined)).total, 0)
  const grouped = await assigned.query({ group: "assignee" }, undefined)
  assert.deepEqual(
    grouped.groups?.map((g) => [g.key, g.count, g.spread]),
    [
      ["Ana", 3, undefined],
      ["Marc", 3, undefined],
      ["Zoé", 3, undefined],
    ],
  )
})

test("past a most of runs, the database orders the rest", async () => {
  const twice = ["status", "priority", "status", "priority"].map((field) => ({
    field,
    dir: "asc" as const,
  }))
  assert.deepEqual(
    (await all(state({ sort: twice }))).map((i) => i.id),
    expected(state({ sort: twice.slice(0, 2) })),
  )
})

test("the case is matched in memory among the rows LIKE can narrow to", async () => {
  const reads: string[] = []
  const spied = createPrismaSource({
    model: {
      findMany: async (args) => {
        reads.push(JSON.stringify(args.where))
        return []
      },
      count: async () => 0,
    },
    schema: z.object({ id: z.number(), title: z.string() }),
    scope: () => ({}),
  })
  await spied.query({ q: "title:Login" }, undefined)
  assert.equal(reads[0], '{"title":{"startsWith":"Login"}}')
  reads.length = 0
  // Nothing narrows an accented letter: LIKE only leaves the case of ASCII aside.
  await spied.query({ q: "title:Été" }, undefined)
  assert.equal(reads[0], "{}")
  reads.length = 0
  // Digits have no case: the database answers alone.
  await spied.query({ q: "title:2026", limit: 1 }, undefined)
  assert.deepEqual(reads, ['{"title":{"equals":"2026"}}'])
})

const CHARTS: Partial<ChartConfig>[] = [
  ...CHART_TYPES.map((type) => ({ type })),
  { type: "bar", x: "assignee", group: "status", y: { op: "sum", field: "estimate" } },
  { type: "column", x: "due", bucket: "quarter", y: { op: "avg", field: "estimate" } },
  { type: "line", x: "planned", stats: ["total", "median", "max"], sort: "desc" },
  { type: "pie", x: "labels", maxSlices: 2 },
  { type: "sunburst", x: "status", group: "priority", third: "assignee" },
  { type: "burnup", x: "due", done: "planned", period: "2w" },
  { type: "gauge", target: 40, y: { op: "max", field: "estimate" } },
  { type: "bar", x: "secret", y: { op: "sum", field: "secret" } },
]

test.each(CHARTS)("the chart %j is the one the browser draws", async (asked) => {
  const view = state({
    layout: "chart",
    q: "-title:audit*",
    sort: [{ field: "title", dir: "desc" }],
  })
  const config = resolveChart(asked, source.fields)
  const answer = await source.query({ ...toRequest(view), chart: config, limit: 0 }, {})
  const browser = buildChartModel(
    runView(items, source.fields, view, { today: TODAY }).items,
    source.fields,
    config,
    { today: TODAY },
  )
  assert.deepEqual(answer.items, [])
  // As it crosses the network.
  assert.deepEqual(JSON.parse(JSON.stringify(answer.chart)), JSON.parse(JSON.stringify(browser)))
})

const BLOCKS: [Partial<ViewState>, Partial<ViewState>][] = [
  [{ q: "-title:audit*" }, {}],
  [{ q: "status:todo OR priority:high" }, { q: "title:cart* OR title:login" }],
  [{ q: "assignee:@me" }, { sort: [{ field: "title", dir: "desc" }] }],
  [
    { slice: "status", sliceValue: "todo" },
    { slice: "priority", sliceValue: "high" },
  ],
  [{ sort: [{ field: "estimate", dir: "asc" }] }, { sort: [{ field: "status", dir: "desc" }] }],
  [{ q: "labels:ui" }, { q: "ZOÉ" }],
]

test.each(BLOCKS)("a view held within %j shows what %j shows of it", async (outer, inner) => {
  const [dashboard, block] = [state(outer), state(inner)]
  const context = { today: TODAY, me: "Ana" }
  const browser = runView(
    runView(items, source.fields, dashboard, context).items,
    source.fields,
    block,
    context,
  )
  const answer = await source.query({ ...heldRequest(block, dashboard), limit: 200 }, { me: "Ana" })
  assert.deepEqual(
    answer.items.map((i) => i.id),
    browser.items.map((i) => i.id),
  )
  assert.equal(answer.total, browser.total)
})

test("the numbers carry the total the view asks for, over every item", async () => {
  for (const aggregate of [
    { op: "count" },
    { op: "sum", field: "estimate" },
    { op: "avg", field: "estimate" },
    { op: "max", field: "secret" },
  ] as const) {
    const view = state({ q: "-status:done", aggregate })
    const answer = await source.query({ ...toRequest(view), limit: 0 }, {})
    const visible = runView(items, source.fields, view, { today: TODAY }).items
    assert.equal(
      answer.aggregate,
      aggregate.op === "max" ? visible.length : aggregateOf(visible, aggregate, source.fields),
      aggregate.op,
    )
  }
})

const ROADMAPS: Partial<ViewState>[] = [
  {},
  { markers: ["due", "planned"] },
  { markers: ["due"], group: "status", sort: [{ field: "estimate", dir: "desc" }] },
  { start: "planned", end: "", markers: ["planned", "secret"], group: "priority" },
  { q: "title:cart*", start: "", end: "", zoom: "year" },
  { q: "nothing-at-all", markers: ["due"] },
]

test.each(ROADMAPS)("the roadmap %j is the one the browser draws", async (more) => {
  const view = state({ layout: "roadmap", ...more })
  const browser = buildRoadmap(
    runView(items, source.fields, view, { today: TODAY }).items,
    source.fields,
    view,
    TODAY,
  )
  const request = { ...toRequest(view), roadmap: roadmapDates(source.fields, view), limit: 200 }
  const answer = JSON.parse(JSON.stringify(await source.query(request, {}))) as ViewResponse
  const result = serverResult(answer.items, answer, source.fields, view.group)
  const served = buildRoadmap(result.items, source.fields, view, TODAY, result)
  const seen = ({ rangeStart, rangeEnd, markers, rows }: typeof browser) => ({
    rangeStart,
    rangeEnd,
    markers: markers.map((m) => [m.field, m.date, m.items.map((i) => [i.id, i.title])]),
    rows: rows.map((r) => [r.key, r.label, r.entries.map((e) => [e.item.id, e.start, e.end])]),
  })
  assert.deepEqual(seen(served), seen(browser))
})

test("the axis and the markers are of every item, before their rows are sent", async () => {
  const view = state({ layout: "roadmap", markers: ["due"], group: "status" })
  const roadmap = roadmapDates(source.fields, view)
  const [first, all] = await Promise.all(
    [1, 200].map((limit) => source.query({ ...toRequest(view), roadmap, limit }, {})),
  )
  assert.equal(first?.items.length, 1)
  assert.deepEqual(first?.roadmap, all?.roadmap)
  // What says which group an unloaded item is in comes with it.
  assert.ok(first?.roadmap?.markers.every((m) => m.items.every((i) => "status" in i)))
})

test("a chart is named in the reader's language, and refused when it is not one", async () => {
  const chart = resolveChart({ x: "due" }, source.fields)
  const french = await source.query({ chart, locale: "fr", limit: 0 }, {})
  assert.match(french.chart?.categories[0]?.label ?? "", /déc/)
  for (const request of [
    { chart: { ...chart, type: "donut" } },
    { chart: { ...chart, y: { op: "median" } } },
    { chart, locale: "not a locale" },
  ])
    await assert.rejects(() => source.query(request, {}), RequestError, JSON.stringify(request))
})

test("a database that minds the case is told not to", async () => {
  const asked: unknown[] = []
  const postgres = createPrismaSource({
    model: {
      findMany: async () => [],
      count: async (args) => {
        asked.push(args.where)
        return 0
      },
    },
    schema: z.object({ id: z.number(), title: z.string() }),
    scope: () => ({}),
    mode: "insensitive",
  })
  await postgres.query({ q: "title:Ab title:x* cart" }, undefined)
  const written = JSON.stringify(asked[0])
  assert.match(written, /"equals":"Ab","mode":"insensitive"/)
  assert.match(written, /"startsWith":"x","mode":"insensitive"/)
  assert.match(written, /"startsWith":"cart","mode":"insensitive"/)
})

test("a schema the view can't show is refused, and says why", () => {
  const make = (shape: z.ZodRawShape, columns?: Record<string, string>) => () =>
    createPrismaSource({
      ...dialect,
      model: db.issue,
      schema: z.object(shape),
      scope: () => ({}),
      columns,
    })
  assert.throws(make({ title: z.string() }), /needs an `id`/)
  assert.throws(make({ id: z.number(), meta: z.object({ a: z.string() }) }), /can't be shown/)
  assert.throws(make({ id: z.number(), tags: z.array(z.string()) }), /needs a column of a relation/)
  assert.throws(make({ id: z.number(), who: z.string() }, { who: "a.b.c" }), /one relation at most/)
})

/** Changes rows for one test, then puts them back. */
async function having(changes: [number, Record<string, unknown>][], run: () => Promise<void>) {
  const kept = items.map((i) => ({ ...i }))
  const write = async (id: number, data: Record<string, unknown>) => {
    await db.issue.update({ where: { id }, data })
  }
  try {
    for (const [id, data] of changes) {
      await write(id, data)
      const due = data.due as Date | undefined
      Object.assign(items[id - 1] as Item, data, due ? { due: due.toISOString().slice(0, 10) } : {})
    }
    await run()
  } finally {
    for (const [id, data] of changes) {
      const before = kept[id - 1] as Record<string, unknown>
      await write(
        id,
        Object.fromEntries(
          Object.keys(data).map((key) => [
            key,
            key === "due" && before.due ? new Date(before.due as string) : before[key],
          ]),
        ),
      )
      items[id - 1] = kept[id - 1] as Item
    }
  }
}

// Orders a database can't make by itself: the server reads the rows and orders them as the browser.
const MIXED: Partial<ViewState>[] = [
  {
    sort: [
      { field: "assignee", dir: "asc" },
      { field: "status", dir: "asc" },
    ],
  },
  {
    sort: [
      { field: "estimate", dir: "asc" },
      { field: "status", dir: "desc" },
    ],
  },
  {
    sort: [
      { field: "title", dir: "asc" },
      { field: "assignee", dir: "asc" },
    ],
  },
  {
    sort: [
      { field: "estimate", dir: "asc" },
      { field: "assignee", dir: "desc" },
    ],
  },
  { group: "assignee", sort: [{ field: "priority", dir: "asc" }] },
  { group: "estimate", sort: [{ field: "urgent", dir: "desc" }] },
]

test.each(MIXED)("order %j is the browser's though the database can't make it", async (more) => {
  const view = state(more)
  assert.deepEqual(
    (await all(view)).map((i) => i.id),
    expected(view),
  )
})

test("dates and times are ordered by their day, then by what follows", () => {
  const day = (time: string) => ({ due: new Date(`2026-03-01T${time}:00Z`) })
  return having(
    [
      [1, day("18:00")],
      [2, day("09:00")],
      [3, day("12:00")],
    ],
    async () => {
      for (const view of [
        state({
          sort: [
            { field: "due", dir: "asc" },
            { field: "title", dir: "asc" },
          ],
        }),
        state({ group: "due", sort: [{ field: "title", dir: "desc" }] }),
      ])
        assert.deepEqual(
          (await all(view)).map((i) => i.id),
          expected(view),
        )
    },
  )
})

test("an empty text comes last, whichever way", () =>
  having(
    [
      [2, { title: "" }],
      [7, { title: "" }],
    ],
    async () => {
      for (const dir of ["asc", "desc"] as const) {
        const view = state({ sort: [{ field: "title", dir }] })
        assert.deepEqual(
          (await all(view)).map((i) => i.id),
          expected(view),
        )
      }
    },
  ))

test("a page follows its item when the order is made here", async () => {
  const view = state({
    sort: [
      { field: "estimate", dir: "asc" },
      { field: "status", dir: "asc" },
    ],
  })
  const ids = expected(view)
  const asked = { ...toRequest(view), limit: 3 }
  const first = await source.query(asked, {})
  // The item the page follows leaves the filter: its place is then counted.
  const gone = first.items[2]?.id as number
  const q = `-title:"${items[gone - 1]?.title}"`
  const after = await source.query({ ...asked, q, cursor: first.next }, {})
  assert.deepEqual(
    after.items.map((i) => i.id),
    ids.filter((id) => id !== gone).slice(2, 5),
  )
})

// What the schema names leaves as it is: groups and filters read the database, not a rewriting.
test.each([
  ["a transform", z.string().transform(() => "***")],
  ["a preprocess", z.preprocess((v) => v, z.string())],
  ["an overwrite", z.string().trim()],
  ["a catch", z.string().catch("***")],
  ["a coercion", z.coerce.string()],
  [
    "a transform behind an option",
    z
      .string()
      .transform(() => "***")
      .nullable(),
  ],
  ["a transform in a list", z.array(z.string().toLowerCase())],
])("a schema with %s is refused", (_, title) => {
  assert.throws(
    () =>
      createPrismaSource({
        ...dialect,
        model: db.issue,
        schema: z.object({ id: z.number(), title }),
        scope: () => ({}),
      }),
    /field "title" changes its value/,
  )
})

test("a schema that rewrites the whole item is refused", () => {
  assert.throws(
    () =>
      createPrismaSource({
        ...dialect,
        model: db.issue,
        schema: z.object({ id: z.number(), title: z.string() }).overwrite((item) => item),
        scope: () => ({}),
      }),
    /the schema changes its values/,
  )
})

const refused = (request: Record<string, unknown>, message: RegExp) =>
  assert.rejects(
    source.query(request, {}),
    (error) => error instanceof RequestError && message.test(error.message),
  )

test("a filter has a most number of conditions and values", async () => {
  const many = Array.from({ length: 101 }, (_, i) => `w${i}`)
  await refused({ q: many.join(" ") }, /at most 100 terms/)
  await refused({ q: `title:${many.join(",")}` }, /at most 100 terms/)
  await refused({ within: { q: many.join(" ") } }, /at most 100 terms/)
  await source.query({ q: many.slice(2).join(" ") }, {})
})

test.each([11, 100])("a search of %i words keeps what the browser keeps", async (words) => {
  for (const q of [
    Array.from({ length: words }, () => "log").join(" "),
    Array.from({ length: words }, (_, i) => `-zz${i}`).join(" "),
  ]) {
    const view = state({ q })
    assert.deepEqual(
      (await all(view)).map((i) => i.id),
      expected(view),
    )
  }
})

test("a search of few words is the database's, within another too", async () => {
  const q = Array.from({ length: 10 }, (_, i) => `-zz${i}`).join(" ")
  const answer = await source.query({ q, within: { q } }, {})
  assert.equal(answer.total, items.length)
})

test("a page is never more than one query takes", async () => {
  const wide = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema,
    scope: () => ({}),
    columns: { assignee: "assignee.name", labels: "labels.name" },
    maxLimit: 5000,
  })
  assert.equal((await wide.query({ limit: 5000 })).items.length, items.length)
})

test("conditions matched here share what they read", async () => {
  let reads = 0
  const counted = createPrismaSource({
    ...dialect,
    model: {
      count: (args) => db.issue.count(args),
      findMany: (args) => {
        reads++
        return db.issue.findMany(args)
      },
    },
    schema,
    scope: () => ({}),
    columns: { assignee: "assignee.name", labels: "labels.name" },
  })
  await counted.query({ q: "a% b% c%", within: { q: "d% e%" }, limit: 0 })
  // Once for each filter, not once for each of its conditions.
  assert.equal(reads, 2)
})

test("a field of too many values is not grouped by", async () => {
  const few = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema,
    scope: () => ({}),
    columns: { assignee: "assignee.name", labels: "labels.name" },
    maxGroups: 5,
  })
  for (const request of [{ group: "title" }, { columnsBy: "title" }])
    await assert.rejects(
      few.query(request),
      (error) => error instanceof RequestError && /more than 5 groups/.test(error.message),
    )
  assert.equal((await few.query({ group: "status" })).groups?.length, 3)
  // Through a relation, the values are counted as the rows are read.
  const fewer = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema,
    scope: () => ({}),
    columns: { assignee: "assignee.name", labels: "labels.name" },
    maxGroups: 2,
  })
  await assert.rejects(fewer.query({ sliceBy: "assignee" }), /more than 2 groups/)
})

test.each(["a", 1.5, 1e12])("a cursor naming %j as an id is refused", (a) => {
  const cursor = btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a })))
  return refused({ cursor }, /the cursor is not one/)
})

test("a cursor further than any row is refused", () =>
  refused(
    { cursor: btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1e300 }))) },
    /the cursor is not one/,
  ))

test.each([
  "due:>@today+99999999y",
  "due:9999-12-31",
  "due:<=9999-12-31",
  "planned:@today-99999999",
  "estimate:<Infinity",
  "estimate:1e999",
  "estimate:>-Infinity",
  "estimate:>Infinity",
])("filter %j answers, as the browser does", async (q) => {
  const view = state({ q })
  assert.deepEqual(
    (await all(view)).map((i) => i.id),
    expected(view),
  )
})

test("the clauses of a filter and a sort, for what the playground's data doesn't hold", () => {
  const described = describe(
    z.object({ id: z.string(), points: z.number(), tags: z.array(z.string()) }),
    { tags: "labels.name" },
  )
  assert.equal(described.id, "string")
  // A number that is always there is under infinity.
  assert.deepEqual(queryWhere(parseQuery("points:<Infinity"), described, { today: TODAY }), {})
  // A list is not sorted on, nor a field that is not exposed.
  assert.deepEqual(
    orderByOf(
      [
        { field: "tags", dir: "asc" },
        { field: "secret", dir: "asc" },
        { field: "points", dir: "desc" },
      ],
      described,
    ),
    [{ points: "desc" }, { id: "asc" }],
  )
})

// SQLite takes 998 values in a query: no list of the items found can be given back to it.
test.each([
  ["", "everything"],
  ["-zz%", "a wildcard of LIKE"],
  ["-été", "an accent"],
  [Array.from({ length: 11 }, (_, i) => `-zz${i}`).join(" "), "many words"],
  ["-zz% -status:done OR bulk%", "a filter of several groups"],
])("more than a thousand items answer to %j (%s)", { timeout: 60_000 }, async (q) => {
  const bulk: Item[] = Array.from({ length: 1100 }, (_, i) => ({
    id: 1000 + i,
    title: `Bulk ${String(i).padStart(4, "0")} 50% done`,
    status: ["todo", "doing", "done"][i % 3] as string,
    priority: null,
    estimate: i % 5,
    due: null,
    planned: null,
    urgent: false,
    assignee: null,
    labels: [],
  }))
  await db.issue.createMany({
    data: bulk.map(({ assignee, labels, ...item }) => item as never),
  })
  try {
    const every = [...items, ...bulk]
    const view = state({
      q,
      group: "status",
      slice: "urgent",
      sliceValue: "false",
      sort: [{ field: "title", dir: "desc" }],
      aggregate: { op: "sum", field: "estimate" },
    })
    const browser = runView(every, source.fields, view, { today: TODAY })
    const answer = await source.query({ ...toRequest(view), limit: 200, columnsBy: "priority" }, {})
    const ids = (browser.groups ?? []).flatMap((g) => g.items.map((i) => i.id))
    assert.equal(answer.total, ids.length)
    assert.deepEqual(
      answer.items.map((i) => i.id),
      ids.slice(0, 200),
    )
    assert.deepEqual(
      answer.groups?.map((g) => [g.key, g.count, g.aggregate]),
      browser.groups?.map((g) => [g.key, g.items.length, g.aggregate]),
    )
    const after = await source.query({ ...toRequest(view), limit: 200, cursor: answer.next }, {})
    assert.deepEqual(
      after.items.map((i) => i.id),
      ids.slice(200, 400),
    )
    assert.ok(answer.slices?.length)
    assert.ok(answer.columns?.length)
    // A chart and a roadmap read every row at once.
    const config = resolveChart({ type: "column", x: "assignee" }, source.fields)
    const drawn = await source.query(
      {
        ...toRequest(state({ q })),
        limit: 0,
        chart: config,
        roadmap: { start: "due", markers: [] },
      },
      {},
    )
    assert.equal(
      drawn.chart?.categories.length,
      buildChartModel(
        runView(every, source.fields, state({ q }), { today: TODAY }).items,
        source.fields,
        config,
        { today: TODAY },
      ).categories.length,
    )
    assert.ok(drawn.roadmap)
  } finally {
    await db.issue.deleteMany({ where: { id: { gte: 1000 } } })
  }
})

const BOUNDS: [string, string][] = [
  ...["min", "max"].flatMap((op) =>
    ["due", "planned", "estimate"].map((field): [string, string] => [op, field]),
  ),
  ["avg", "estimate"],
  ["sum", "assignee"],
  // The items, whatever the field named: not those that have a value.
  ["count", "estimate"],
]

test.each(BOUNDS)("the %s of %s, over all and by group, is the browser's", async (op, field) => {
  const aggregate = { op: op as "min", field }
  for (const q of ["-status:done", "estimate:999"]) {
    const view = state({ q, group: "urgent", aggregate })
    const answer = await source.query({ ...toRequest(view), limit: 0 }, {})
    const browser = runView(items, source.fields, view, { today: TODAY })
    assert.equal(answer.aggregate, aggregateOf(browser.items, aggregate, source.fields))
    assert.deepEqual(
      answer.groups?.map((g) => [g.key, g.aggregate]),
      browser.groups?.map((g) => [g.key, g.aggregate]),
    )
  }
})

test("many matches of a filter read here are counted as few are", async () => {
  const bulk = Array.from({ length: 450 }, (_, i) => ({
    id: 5000 + i,
    title: `half_${i}`,
    status: "todo" as const,
    urgent: false,
  }))
  await db.issue.createMany({ data: bulk })
  try {
    const answer = await source.query(
      { q: "half_", group: "status", aggregate: { op: "sum", field: "estimate" }, limit: 2 },
      {},
    )
    assert.equal(answer.total, 450)
    assert.equal(answer.groups?.[0]?.count, 450)
  } finally {
    await db.issue.deleteMany({ where: { id: { gte: 5000 } } })
  }
})
