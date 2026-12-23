/** What the database hands over that a schema would not read as it is: a source over a stand-in model. */
import assert from "node:assert/strict"
import { test } from "vitest"
import { z } from "zod"
import { createPrismaSource, type PrismaModel } from "./source"

/** What Prisma returns for a Decimal column. */
class Decimal {
  constructor(private value: number) {}
  toNumber(): number {
    return this.value
  }
}

const rows = [
  { id: 1, amount: new Decimal(12.5), seats: 3n, ordered: new Date("2026-03-04T10:00:00Z") },
]
const model: PrismaModel = {
  findMany: async () => rows,
  count: async () => rows.length,
}
const source = (schema: z.ZodObject) =>
  createPrismaSource({ model, schema, scope: () => ({}), today: () => "2026-03-10" })

test("a Decimal and a BigInt are read as numbers", async () => {
  const page = await source(
    z.object({ id: z.number(), amount: z.number(), seats: z.number(), ordered: z.date() }),
  ).query({})
  assert.deepEqual(page.items, [{ id: 1, amount: 12.5, seats: 3, ordered: "2026-03-04" }])
})

test("a date column read as text says it is a z.date()", async () => {
  await assert.rejects(
    source(z.object({ id: z.number(), ordered: z.string() })).query({}),
    /field "ordered" .*z\.date\(\)/,
  )
})

test("any other row that does not match names the field", async () => {
  await assert.rejects(
    source(z.object({ id: z.number(), amount: z.string() })).query({}),
    /a row does not match the schema, field "amount" \(.*\)$/,
  )
})

/** A model whose `status` and `level` are enums of the database, as Prisma describes them. */
function enumerated(asked: string[]): PrismaModel {
  const record = async ({ where }: { where: unknown }) => {
    asked.push(JSON.stringify(where))
    return 0
  }
  return {
    fields: {
      title: { isEnum: false },
      status: { isEnum: true },
      level: { isEnum: true },
    },
    findMany: async () => [],
    count: record,
  }
}

const choices = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["todo", "done"]),
  level: z.enum(["low", "high"]).nullable(),
  role: z.enum(["admin", "member"]).nullable(),
})

test("an enum of the database is never compared with a text it doesn't have", async () => {
  const asked: string[] = []
  const made = createPrismaSource({
    model: enumerated(asked),
    schema: choices,
    scope: () => ({}),
    columns: { role: "owner.role" },
    enums: ["role"],
  })
  for (const request of [
    { q: "no:status" },
    { q: "has:level" },
    { q: "-level:low" },
    { q: "no:role" },
    { slice: { field: "status", value: "" } },
    { slice: { field: "status", value: "nope" } },
    { slice: { field: "level", value: "" } },
    { group: "status" },
    { group: "level" },
    { group: "role" },
    { sliceBy: "role" },
  ])
    await made.query(request, undefined)
  const written = asked.join("\n")
  assert.doesNotMatch(written, /"equals":""|"nope"/)
  assert.match(written, /"level":null/)
})

test("an enum of the database is declared as a choice", () => {
  assert.throws(
    () =>
      createPrismaSource({
        model: enumerated([]),
        schema: z.object({ id: z.number(), status: z.string() }),
        scope: () => ({}),
      }),
    /field "status" is an enum of the database: declare it with z\.enum/,
  )
})

/** What a source asks of its database: the suites of the two databases cover both ways of asking. */
async function asked(request: unknown, mode?: "insensitive"): Promise<string> {
  const written: string[] = []
  const note = ({ where }: { where: unknown }) => void written.push(JSON.stringify(where))
  const made = createPrismaSource({
    model: {
      findMany: async (args) => {
        note(args)
        return []
      },
      count: async (args) => {
        note(args)
        return 0
      },
    },
    schema: z.object({
      id: z.number(),
      title: z.string(),
      status: z.enum(["todo", "done"]),
    }),
    scope: () => ({}),
    today: () => "2026-03-10",
    ...(mode ? { mode } : {}),
  })
  await made.query(request, undefined)
  return written.join("\n")
}

test("a database told to leave the case aside is asked so, and only it", async () => {
  for (const q of ["cart", "title:Été", "title:lo*n"]) {
    assert.match(await asked({ q }, "insensitive"), /"mode":"insensitive"/)
    assert.doesNotMatch(await asked({ q }), /"mode"/)
  }
})

test("a choice written as text is also looked for empty", async () => {
  assert.match(await asked({ group: "status" }), /"status":""/)
})

test("the rows read for a filter matched here are narrowed with the case left aside", async () => {
  // Nothing escapes `_` for LIKE: the database reads more rows, and they are matched here.
  assert.match(await asked({ q: "été_" }, "insensitive"), /"contains":"été_","mode":"insensitive"/)
})

/** The clause a source writes for a filter, over columns as Prisma describes them. */
async function written(q: string, mode?: "insensitive"): Promise<string> {
  const clauses: string[] = []
  const made = createPrismaSource({
    model: {
      fields: {
        count: { typeName: "Int" },
        views: { typeName: "BigInt" },
        code: { typeName: "String" },
      },
      findMany: async () => [],
      count: async ({ where }) => {
        clauses.push(JSON.stringify(where))
        return 0
      },
    },
    schema: z.object({
      id: z.number(),
      count: z.number().nullable(),
      views: z.number(),
      seats: z.int32().nullable(),
      code: z.uuid().nullable(),
    }),
    scope: () => ({}),
    columns: { seats: "room.seats" },
    today: () => "2026-03-10",
    ...(mode ? { mode } : {}),
  })
  await made.query({ q }, undefined)
  return clauses.join("\n")
}

const UUID = "3F2B8C1E-1111-4222-8333-444455556666"
// The source does not even ask what nothing can match.
const nothing = ""

test.each([
  ["count:2.5", nothing],
  ["count:>2.5", '{"count":{"gt":2}}'],
  ["count:>=2.5", '{"count":{"gte":3}}'],
  ["count:<1e12", '{"NOT":'],
  ["count:>1e12", nothing],
  ["count:>-1e12", '{"NOT":'],
  ["count:<-1e12", nothing],
  ["count:-1e12", nothing],
  ["views:<1e30", "{}"],
  // All of them: their negation is none.
  ["-views:<1e30", nothing],
  ["seats:>1e12", nothing],
  [`code:${UUID}`, `{"equals":"${UUID}"}`],
  ["code:abc", nothing],
])("the database is asked %j only what its column holds", async (q, clause) => {
  const asked = await written(q)
  if (clause === nothing) assert.equal(asked, "")
  else assert.ok(asked.includes(clause), asked)
})

test("a uuid is asked in lower case where case is left aside, and is no free text", async () => {
  assert.ok((await written(`code:${UUID}`, "insensitive")).includes(UUID.toLowerCase()))
  assert.equal((await written("abc", "insensitive")).includes("code"), false)
  // Nothing narrows the rows read for a part of one.
  for (const q of ["code:3f*", "code:>3f", `code:3f*,${UUID}`])
    assert.equal(await written(q, "insensitive"), "")
})

test("a JSON column is refused when the source is made", () => {
  assert.throws(
    () =>
      createPrismaSource({
        model: { ...model, fields: { meta: { typeName: "Json" } } },
        schema: z.object({ id: z.number(), meta: z.string() }),
        scope: () => ({}),
      }),
    /field "meta" is a JSON column/,
  )
})

test("a slice and an instant ask what the column holds too", async () => {
  const clauses: string[] = []
  const made = createPrismaSource({
    model: {
      fields: {
        count: { typeName: "Int" },
        code: { typeName: "String" },
        id: { typeName: "BigInt" },
      },
      findMany: async () => [],
      count: async ({ where }) => {
        clauses.push(JSON.stringify(where))
        return 0
      },
    },
    schema: z.object({ id: z.number(), count: z.number(), code: z.uuid(), at: z.date() }),
    scope: () => ({}),
  })
  for (const [field, value] of [
    ["count", "3"],
    ["count", "x"],
    ["code", UUID],
    ["at", "0000-Q1"],
  ])
    await made.query({ slice: { field, value } }, undefined)
  await made.query({ q: "at:>=0000-01-01" }, undefined)
  await made.query({ q: "at:<0000-01-01" }, undefined)
  // A year the database doesn't keep is never written to it.
  assert.doesNotMatch(clauses.join("\n"), /0000-/)
  assert.match(clauses.join("\n"), /"count":\{"equals":3\}/)
  // A cursor past what a BigInt key can be in JSON is not one of this source's.
  const cursor = btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a: 1e300 })))
  await assert.rejects(made.query({ cursor }, undefined), /the cursor is not one/)
})

test("a wildcard with a letter of no ASCII is compared here when the case matters", async () => {
  assert.equal(await asked({ q: "title:é*" }), "{}")
  assert.match(await asked({ q: "title:é*" }, "insensitive"), /"startsWith":"é"/)
})

test("one part beside a star is the database's to find", async () => {
  assert.match(await asked({ q: "title:2026*" }), /"startsWith":"2026"/)
  assert.doesNotMatch(await asked({ q: "title:2026*" }), /endsWith/)
  assert.match(await asked({ q: "title:*2026" }), /"endsWith":"2026"/)
})
