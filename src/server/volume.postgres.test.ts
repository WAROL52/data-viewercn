/**
 * 200 000 rows, the same at every run. What is proved are properties: how PostgreSQL reads them
 * (`EXPLAIN`), how many rows come to the server, and that no page loses or repeats one.
 */
import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"
import { z } from "zod"
import { createClient } from "../../playground/prisma/postgres/client"
import type { SortRule } from "../model/state"
import { url } from "../test/database"
import { createPrismaSource, type PrismaModel } from "./source"

const ROWS = 200_000
const PROJECTS = 4
/** What a request may take on a slow runner: far above what it takes. */
const BUDGET = 10_000

const db = createClient(url, { log: true })
const sent: { query: string; params: string }[] = []
;(
  db as unknown as { $on: (event: "query", listener: (e: (typeof sent)[number]) => void) => void }
).$on("query", (event) => void sent.push(event))

/** The rows each read brought back. */
let brought: number[] = []
const model: PrismaModel = {
  fields: db.ticket.fields,
  findMany: async (args) => {
    const rows = await db.ticket.findMany(args)
    brought.push(rows.length)
    return rows
  },
  count: (args) => db.ticket.count(args),
  aggregate: (args) => db.ticket.aggregate(args),
  groupBy: (args) => db.ticket.groupBy(args),
}

const source = createPrismaSource<number>({
  model,
  schema: z.object({
    id: z.number(),
    title: z.string(),
    status: z.enum(["todo", "doing", "done"]),
    priority: z.enum(["p0", "p1", "p2"]).nullable(),
    estimate: z.number().nullable(),
    due: z.date().nullable(),
    owner: z.string().nullable(),
  }),
  scope: (project) => ({ project }),
  columns: { owner: "owner.name" },
  mode: "insensitive",
})

beforeAll(async () => {
  await db.ticket.deleteMany()
  await db.member.deleteMany()
  await db.$executeRawUnsafe(`
    INSERT INTO "Member" SELECT n, 'member ' || lpad(n::text, 3, '0') FROM generate_series(1, 100) n`)
  await db.$executeRawUnsafe(`
    INSERT INTO "Ticket" (id, project, title, status, priority, estimate, due, "ownerId")
    SELECT n, n % ${PROJECTS},
      'ticket ' || lpad(((n * 7919) % 100000)::text, 6, '0'),
      (ARRAY['todo', 'doing', 'done'])[1 + n % 3]::"Status",
      CASE WHEN n % 5 = 0 THEN NULL ELSE (ARRAY['p0', 'p1', 'p2'])[1 + n % 7 % 3]::"Priority" END,
      CASE WHEN n % 11 = 0 THEN NULL ELSE n % 100 END,
      CASE WHEN n % 13 = 0 THEN NULL ELSE date '2025-01-01' + (n % 730) END,
      CASE WHEN n % 9 = 0 THEN NULL ELSE 1 + n % 100 END
    FROM generate_series(1, ${ROWS}) n`)
  // The indexes of a descending sort, which Prisma's schema can't write.
  for (const column of ["estimate", "due"])
    await db.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "Ticket_${column}_desc" ON "Ticket" (project, ${column} DESC NULLS LAST, id)`)
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "Ticket_title_desc" ON "Ticket" (project, title DESC, id)`,
  )
  await db.$executeRawUnsafe(`ANALYZE`)
}, 120_000)

afterAll(async () => {
  await db.ticket.deleteMany()
  await db.member.deleteMany()
  await db.$disconnect()
})

/** A request of project 1, with what it asked and what it brought back. */
async function ask(request: Record<string, unknown>) {
  sent.length = 0
  brought = []
  const start = performance.now()
  const answer = await source.query(request, 1)
  assert.ok(performance.now() - start < BUDGET, `${JSON.stringify(request)} is too slow`)
  return { answer, queries: [...sent], brought: [...brought] }
}

/** How PostgreSQL ran a query Prisma sent. */
async function plan({ query, params }: (typeof sent)[number]): Promise<string> {
  const values = (JSON.parse(params) as (string | number | null)[]).map((value) =>
    value === null
      ? "NULL"
      : typeof value === "number"
        ? String(value)
        : `'${value.replaceAll("'", "''")}'`,
  )
  return db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`PREPARE explained AS ${query}`)
    const lines = await tx.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(
      `EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) EXECUTE explained(${values.join(",")})`,
    )
    await tx.$executeRawUnsafe("DEALLOCATE explained")
    return lines.map((line) => line["QUERY PLAN"]).join("\n")
  })
}

const pageQueries = (queries: typeof sent) =>
  queries.filter((q) => /FROM "public"\."Ticket".* ORDER BY/s.test(q.query))

const sorts: SortRule[][] = [
  [],
  ...["title", "estimate", "due"].flatMap((field) => [
    [{ field, dir: "asc" as const }],
    [{ field, dir: "desc" as const }],
  ]),
]

test.each(sorts)("a first page sorted %j is read in the order of an index", async (...sort) => {
  const { answer, queries, brought } = await ask({ sort, limit: 50, itemsOnly: true })
  assert.equal(answer.items.length, 50)
  assert.equal(answer.total, ROWS / PROJECTS)
  assert.deepEqual(brought, [51])
  for (const query of pageQueries(queries)) {
    const read = await plan(query)
    assert.match(read, /Index (Only )?Scan/, read)
    assert.doesNotMatch(read, /Seq Scan on "?Ticket|\bSort\b/, read)
  }
})

test.each(sorts)("the pages after it sorted %j bring back a page and no more", async (...sort) => {
  let cursor: string | undefined
  for (let page = 0; page < 4; page++) {
    const { answer, queries, brought } = await ask({
      sort,
      limit: 200,
      itemsOnly: true,
      ...(cursor ? { cursor } : {}),
    })
    cursor = answer.next
    assert.ok(cursor)
    assert.ok(Math.max(...brought) <= 201, `brought ${brought}`)
    for (const query of pageQueries(queries)) assert.match(query.query, / LIMIT /)
  }
})

test("pages cut through thousands of equal values lose and repeat none", {
  timeout: 120_000,
}, async () => {
  const seen: number[] = []
  let cursor: string | undefined
  const request = { sort: [{ field: "estimate", dir: "asc" }], limit: 200, itemsOnly: true }
  // Every 25th page from the start would hide a shift: all of the first 60 are followed.
  for (let page = 0; page < 60; page++) {
    const { answer } = await ask({ ...request, ...(cursor ? { cursor } : {}) })
    seen.push(...answer.items.map((i) => i.id as number))
    cursor = answer.next
  }
  const expected = await db.ticket.findMany({
    where: { project: 1 },
    orderBy: [{ estimate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    select: { id: true },
    take: seen.length,
  })
  assert.deepEqual(
    seen,
    expected.map((row) => row.id),
  )
})

test("the sums, the counts and the groups are the database's", async () => {
  const { answer, queries, brought } = await ask({
    group: "status",
    sliceBy: "priority",
    aggregate: { op: "sum", field: "estimate" },
    limit: 50,
  })
  assert.equal(
    answer.groups?.reduce((sum, group) => sum + group.count, 0),
    ROWS / PROJECTS,
  )
  // No row is read to be counted: only the page comes back.
  assert.ok(brought.reduce((sum, n) => sum + n, 0) <= 51, `brought ${brought}`)
  assert.ok(queries.length < 60, `${queries.length} queries`)
  const [{ sum }] = await db.$queryRawUnsafe<[{ sum: number }]>(
    `SELECT sum(estimate)::int AS sum FROM "Ticket" WHERE project = 1`,
  )
  assert.equal(answer.aggregate, sum)
})

test("what has to be read row by row is read a run at a time", async () => {
  const before = process.memoryUsage().heapUsed
  const { answer, brought } = await ask({ group: "owner", limit: 50 })
  // The owners of this project, and the tickets without one.
  assert.equal(answer.groups?.length, 26)
  assert.ok(Math.max(...brought) <= 900)
  // Generous: the rows read are not held.
  assert.ok(process.memoryUsage().heapUsed - before < 300_000_000)
})

test.each(["group", "sliceBy", "columnsBy"])(
  "a field with a hundred thousand values is refused as %s, after few rows",
  async (key) => {
    brought = []
    await assert.rejects(source.query({ [key]: "title", limit: 0 }, 1), /more than 200 groups/)
    assert.ok(brought.reduce((sum, n) => sum + n, 0) <= 900)
  },
)

test("a wildcard inside a value reads only the rows its parts can be in", async () => {
  const { answer, brought } = await ask({ q: 'title:"ticket 0001_3"', limit: 50, itemsOnly: true })
  // `_` is itself, and no title holds one: LIKE only narrows what is then compared here.
  assert.equal(answer.total, 0)
  assert.ok(brought.reduce((sum, n) => sum + n, 0) < 1000, `brought ${brought}`)
  const inside = await ask({ q: "title:*0001_*", limit: 50, itemsOnly: true })
  assert.equal(inside.answer.total, 0)
  assert.ok(inside.brought.reduce((sum, n) => sum + n, 0) < 5000, `brought ${inside.brought}`)
})
