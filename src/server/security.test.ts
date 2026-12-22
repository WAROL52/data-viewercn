/** What a request may not do, said case by case; `fuzz.test.ts` draws the rest at random. */
import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"
import { z } from "zod"
import { db, dialect } from "../test/database"
import { createPrismaSource, type PrismaModel, RequestError } from "./source"

const schema = z.object({ id: z.number(), title: z.string(), assignee: z.string().nullable() })

/** Every clause and selection the database is asked. */
const asked: unknown[] = []
const model: PrismaModel = {
  findMany: (args) => {
    asked.push(args)
    return db.issue.findMany(args)
  },
  count: (args) => {
    asked.push(args)
    return db.issue.count(args)
  },
}
const source = createPrismaSource({
  ...dialect,
  model,
  schema,
  columns: { assignee: "assignee.name" },
  scope: () => ({ urgent: false }),
})

beforeAll(async () => {
  await db.issue.deleteMany()
  await db.user.deleteMany()
  await db.user.create({ data: { name: "Ana" } })
  await db.issue.createMany({
    data: [
      { id: 1, title: "shown", status: "todo", assigneeId: null },
      { id: 2, title: "hidden", status: "done", urgent: true },
      { id: 3, title: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab", status: "todo" },
    ],
  })
})
afterAll(async () => {
  await db.issue.deleteMany()
  await db.user.deleteMany()
  await db.$disconnect()
})

test.each([
  "status:done",
  "urgent:true",
  "assigneeId:1",
  "assignee.name:Ana",
  "assignee.issues:1",
  "id:2",
  "createdAt:>2000-01-01",
])("%j asks nothing of a column the schema doesn't name", async (q) => {
  asked.length = 0
  assert.equal((await source.query({ q }, undefined)).total, 0)
  const written = JSON.stringify(asked)
  assert.doesNotMatch(written, /status|assigneeId|createdAt|issues|"id":2/)
})

test.each([
  { only: { field: "title", value: "hidden" } },
  { slice: { field: "title", value: "hidden" } },
  { within: { q: "hidden" } },
  { q: "hidden OR title:hidden OR title:*idden" },
  { q: "title:h_dden OR hidden" },
  { cursor: btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a: 2 }))), q: "hidden" },
])("the scope holds against %j", async (request) => {
  const answer = await source.query(request, undefined)
  assert.doesNotMatch(JSON.stringify(answer), /hidden/)
  assert.equal(answer.total, 0)
})

test.each([
  `title:${"*a".repeat(900)}*c`,
  "*a".repeat(900),
  Array.from({ length: 100 }, () => "a*a*a*a*a*a*a*b").join(" "),
  Array.from({ length: 100 }, (_, i) => `z${i}_`).join(" OR "),
  `assignee:${Array.from({ length: 99 }, (_, i) => `*z${i}*a*`).join(",")}`,
  Array.from({ length: 50 }, (_, i) => `assignee:*z${i}*a*`).join(" "),
])("a pattern made to take long does not (%#)", async (q) => {
  const start = performance.now()
  await source.query({ q }, undefined)
  assert.ok(performance.now() - start < 3000)
})

test.each([
  { q: "a".repeat(2001) },
  { slice: { field: "title", value: "a".repeat(501) } },
  { sort: Array.from({ length: 11 }, () => ({ field: "title", dir: "asc" })) },
  { roadmap: { markers: Array.from({ length: 11 }, () => "title") } },
  { q: Array.from({ length: 101 }, () => "a").join(" ") },
])("what is larger than a view writes is refused (%#)", async (request) => {
  await assert.rejects(source.query(request, undefined), RequestError)
})

test("a row removed between the order and the page is left out", async () => {
  const racing = createPrismaSource({
    ...dialect,
    model: {
      count: (args) => db.issue.count(args),
      findMany: async (args) => {
        const rows = await db.issue.findMany(args)
        // The rows of the page, once their ids were chosen: the first one is gone.
        return JSON.stringify(args.where).includes('"in"') ? rows.slice(1) : rows
      },
    },
    schema,
    columns: { assignee: "assignee.name" },
    scope: () => ({ urgent: false }),
  })
  // A wildcard is matched in memory, and the order of two relations is made there.
  const answer = await racing.query(
    {
      sort: [
        { field: "title", dir: "asc" },
        { field: "assignee", dir: "asc" },
      ],
    },
    undefined,
  )
  assert.equal(answer.items.length, 1)
})

test("lists of ids named to the database stay within what it takes", {
  timeout: 60_000,
}, async () => {
  const many = Array.from({ length: 1200 }, (_, i) => ({
    id: 100 + i,
    // 400 rows match each of the two filters, and more than a page of them match neither.
    title: `row_${i < 400 ? "x_" : ""}${i}`,
    status: "todo" as const,
  }))
  await db.issue.createMany({ data: many })
  try {
    const answer = await source
      .query(
        {
          q: "row_",
          within: { q: "x_" },
          sort: [
            { field: "title", dir: "asc" },
            { field: "assignee", dir: "asc" },
          ],
          group: "title",
          itemsOnly: true,
          limit: 200,
        },
        undefined,
      )
      .catch((error) => error)
    assert.equal(answer.total, 400, String(answer))
    const paged = await source.query(
      { q: "x_", within: { q: "x_" }, limit: 200, itemsOnly: true },
      undefined,
    )
    assert.equal(paged.total, 400)
  } finally {
    await db.issue.deleteMany({ where: { id: { gte: 100 } } })
  }
})
