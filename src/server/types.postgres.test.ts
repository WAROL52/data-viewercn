/**
 * A column of each kind PostgreSQL has. The reference is the browser's engine, as for the shared
 * suite: what it keeps of these items, the server keeps.
 */
import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"
import { z } from "zod"
import { createClient } from "../../playground/prisma/postgres/client"
import { buildChartModel } from "../model/chart"
import { runView, toRequest } from "../model/engine"
import type { Item } from "../model/fields"
import { defaultState, resolveChart, type ViewState, ZOOMS } from "../model/state"
import { url } from "../test/database"
import { createPrismaSource, RequestError } from "./source"

const db = createClient(url)
const TODAY = "2026-03-10"

const schema = z.object({
  id: z.number(),
  title: z.string(),
  code: z.uuid().nullable(),
  count: z.number().nullable(),
  amount: z.number().nullable(),
  views: z.number().nullable(),
  ratio: z.number().nullable(),
  day: z.date().nullable(),
  local: z.date().nullable(),
  instant: z.date().nullable(),
  owner: z.string().nullable(),
  role: z.enum(["admin", "member"]).nullable(),
})

const options = {
  schema,
  scope: () => ({}),
  columns: { owner: "owner.name", role: "owner.role" },
  enums: ["role"],
  mode: "insensitive" as const,
  today: () => TODAY,
}
const source = createPrismaSource({ ...options, model: db.sample })

const CODE = "3f2b8c1e-1111-4222-8333-444455556666"
// title, code, count, amount, views, ratio, day, local, instant, owner
const ROWS = [
  ["100_done", CODE, 3, 0.1, 5, 0.5, "2026-03-10", "2026-03-10T00:00:00", "2026-03-10T23:59:59", 1],
  ["100Xdone", null, 2, 0.2, 9_007_199_254, 2.5, "2026-03-09", null, "2026-03-11T00:00:00", 2],
  ["a\\b", null, -2, -1.5, 0, null, null, "2026-02-28T12:00:00", null, null],
  ["100% sure", null, null, null, null, -0.5, "2025-12-31", null, null, 1],
  ["ab", null, 0, 1000000.01, -5, 1e300, "2026-05-20", null, null, 2],
  ["Été", null, 7, 7, 7, 7, null, null, null, null],
  ["ÉTÉ indien", null, 8, 8.5, 8, 8, "2026-03-31", null, null, 1],
  ["straße 😀", null, 13, 13, 13, 13, "2026-04-01", null, null, null],
  ["", null, 1, 1, 1, 1, null, null, null, null],
] as const

const OWNERS = [
  { id: 1, name: "Zoé", role: "admin" as const },
  { id: 2, name: "ana_b", role: "member" as const },
]

const items: Item[] = ROWS.map(
  ([title, code, count, amount, views, ratio, day, local, instant, owner], index) => ({
    id: index + 1,
    title,
    code,
    count,
    amount,
    views,
    ratio,
    day,
    local: local?.slice(0, 10) ?? null,
    instant: instant?.slice(0, 10) ?? null,
    owner: OWNERS.find((o) => o.id === owner)?.name ?? null,
    role: OWNERS.find((o) => o.id === owner)?.role ?? null,
  }),
)

const at = (text: string | null) => (text ? new Date(`${text}Z`) : null)

beforeAll(async () => {
  await db.sample.deleteMany()
  await db.owner.deleteMany()
  await db.owner.createMany({ data: OWNERS })
  await db.sample.createMany({
    data: ROWS.map(
      ([title, code, count, amount, views, ratio, day, local, instant, ownerId], index) => ({
        id: index + 1,
        title,
        code,
        count,
        amount,
        views,
        ratio,
        day: day ? at(`${day}T00:00:00`) : null,
        local: at(local),
        instant: at(instant),
        ownerId,
      }),
    ),
  })
})
afterAll(() => db.$disconnect())

const state = (more: Partial<ViewState>): ViewState => ({ ...defaultState(), ...more })

async function same(view: ViewState) {
  const answer = await source.query({ ...toRequest(view), limit: 200 }, undefined)
  const browser = runView(items, source.fields, view, { today: TODAY })
  const expected = browser.groups ? browser.groups.flatMap((g) => g.items) : browser.items
  assert.deepEqual(
    answer.items.map((i) => i.id),
    expected.map((i) => i.id),
  )
}

test.each([
  // What `LIKE` reads as a joker or an escape is only itself.
  "title:100_done",
  "-title:100_done",
  "title:100_DONE",
  "title:a\\b",
  "title:A\\B*",
  "a\\b",
  '"100%"',
  "title:100%*",
  "owner:ana_b",
  "owner:anaXb",
  // Case, accents, and letters outside the basic plane.
  "été",
  "ÉTÉ",
  "title:été",
  "title:*TÉ*",
  "ete",
  "straße",
  "STRASSE",
  "😀",
  // Whole numbers, which the database reads as such or not at all.
  "count:3",
  "count:2.5",
  "-count:2.5",
  "count:>2.5",
  "count:>=2.5",
  "count:<2.5",
  "count:<=2.5",
  "count:<=-1.5",
  "count:>-2.5",
  "count:1..2.5",
  "count:1e12",
  "count:<1e12",
  "count:>1e12",
  "count:>-1e12",
  "count:<-1e12",
  "views:2.5",
  "views:>2.5",
  "views:9007199254",
  "views:<1e30",
  "views:>1e30",
  "amount:0.1",
  "amount:>0.1",
  "amount:1000000.01",
  "amount:<1e300",
  "ratio:2.5",
  "ratio:>1e299",
  // Dates, whatever the column keeps of the day.
  "day:2026-03-10",
  "day:>2026-03-09",
  "day:2026-03",
  "day:>=0000-01-01",
  "day:<0000-01-01",
  "day:0000-01-01",
  "-day:0000-01-01",
  "no:day",
  "local:2026-03-10",
  "local:<=2026-02-28",
  "instant:2026-03-10",
  "instant:>2026-03-10",
  "instant:>0000-12-31",
  // An identifier is compared whole.
  `code:${CODE}`,
  `code:${CODE.toUpperCase()}`,
  "code:abc",
  "-code:abc",
  "code:3f2b*",
  "has:code",
  "no:code",
  // An enum read through a relation.
  "role:admin",
  "role:adm*",
  "-role:admin",
  "no:role",
])("filter %j keeps what the browser keeps", (q) => same(state({ q })))

test.each(["count", "amount", "views", "ratio", "day", "local", "role", "code", "title"])(
  "sorted by %s, empty values come last either way",
  async (field) => {
    for (const dir of ["asc", "desc"] as const) await same(state({ sort: [{ field, dir }] }))
  },
)

test.each([
  ["count", "3"],
  ["count", "2.5"],
  ["count", "1e12"],
  ["views", "2.5"],
  ["amount", "0.1"],
  ["code", ""],
  ["code", CODE],
  ["code", "abc"],
  ["day", "0000-Q1"],
  ["day", "2026-03"],
  ["role", ""],
  ["role", "nope"],
  ["title", "a\\b"],
  ["title", "100_done"],
])("the slice %s = %j holds what the browser holds", (field, value) =>
  same(state({ slice: field, sliceValue: value })),
)

test.each(["count", "amount", "role", "code", "day", "owner"])(
  "groups by %s count and add up as the browser does",
  async (group) => {
    const view = state({ group, aggregate: { op: "sum", field: "amount" } })
    const answer = await source.query(toRequest(view), undefined)
    const browser = runView(items, source.fields, view, { today: TODAY })
    assert.deepEqual(
      answer.groups?.map((g) => [g.key, g.count, g.aggregate]),
      browser.groups?.map((g) => [g.key, g.items.length, g.aggregate]),
    )
  },
)

test("decimals and big integers leave as numbers", async () => {
  const [first] = (await source.query({ limit: 1 }, undefined)).items
  assert.deepEqual(first, items[0])
})

test.each([
  { q: "a\u0000" },
  { slice: { field: "title", value: "\u0000" } },
  { only: { field: "title", value: "\u0000" } },
  { within: { q: "\u0000" } },
  { cursor: btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a: 1e300 }))) },
  { cursor: btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a: 1.5 }))) },
])("what the database can't hold is refused, not thrown: %j", async (request) => {
  await assert.rejects(source.query(request, undefined), RequestError)
})

test("a key too large for a number of JSON is paged over", async () => {
  await db.ledger.deleteMany()
  await db.ledger.createMany({
    data: [1n, 2n, 3_000_000_000n].map((id) => ({ id, title: `entry ${id}` })),
  })
  const ledger = createPrismaSource({
    model: db.ledger,
    schema: z.object({ id: z.number(), title: z.string() }),
    scope: () => ({}),
    mode: "insensitive",
  })
  for (const sort of [[], [{ field: "title", dir: "desc" }]]) {
    const first = await ledger.query({ limit: 2, sort }, undefined)
    const rest = await ledger.query({ limit: 2, sort, cursor: first.next }, undefined)
    assert.deepEqual([...first.items, ...rest.items].map((i) => i.id).sort(), [1, 2, 3_000_000_000])
    // The answer crosses the network.
    JSON.stringify(first)
  }
})

test.each([
  [z.object({ id: z.number(), meta: z.string() }), /field "meta" is a JSON column/],
  [z.object({ id: z.number(), tags: z.array(z.string()) }), /a list is read through a relation/],
])("a column the view can't filter is refused when the source is made", (made, message) => {
  assert.throws(
    () => createPrismaSource({ model: db.sample, schema: made, scope: () => ({}) }),
    message,
  )
})

/** A client whose sessions tell another time than the database's. */
async function inZone(
  zone: string,
  run: (client: ReturnType<typeof createClient>) => Promise<void>,
) {
  const zoned = new URL(url)
  zoned.searchParams.set("options", `-c TimeZone=${zone}`)
  const client = createClient(zoned.href)
  try {
    await run(client)
  } finally {
    await client.$disconnect()
  }
}

test("a session in UTC reads instants as the days they are", () =>
  inZone("UTC", async (client) => {
    const zoned = createPrismaSource({ ...options, model: client.sample })
    const answer = await zoned.query({ q: "instant:2026-03-10" }, undefined)
    assert.deepEqual(
      answer.items.map((i) => [i.id, i.instant]),
      [[1, "2026-03-10"]],
    )
  }))

// Not a wish: what Prisma's adapter does today, and why the documentation asks for UTC. The day
// this fails, the request can be dropped.
test("a session in another zone shifts every instant (Prisma 7.10.1)", () =>
  inZone("Pacific/Auckland", async (client) => {
    const zoned = createPrismaSource({ ...options, model: client.sample })
    const answer = await zoned.query({ q: "instant:2026-03-10" }, undefined)
    assert.deepEqual(answer.items, [])
  }))

test.each(ZOOMS)(
  "a chart by %s over instants at the edges of a day is the browser's",
  async (bucket) => {
    for (const x of ["instant", "local", "day"]) {
      const chart = resolveChart(
        { type: "column", x, bucket, y: { op: "sum", field: "amount" } },
        source.fields,
      )
      const answer = await source.query({ chart, limit: 0 }, undefined)
      const browser = buildChartModel(items, source.fields, chart, { today: TODAY })
      assert.deepEqual(
        JSON.parse(JSON.stringify(answer.chart)),
        JSON.parse(JSON.stringify(browser)),
      )
    }
  },
)
