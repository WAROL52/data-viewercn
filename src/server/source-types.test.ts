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
