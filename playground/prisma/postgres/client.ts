/** A Prisma client on PostgreSQL, for the tests of the adapter. */
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../../generated/prisma-postgres/client.ts"

/** With `log`, the client tells each query it sends, to `$on("query")`. */
export const createClient = (url: string, { log = false } = {}): PrismaClient =>
  new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
    ...(log ? { log: [{ emit: "event", level: "query" }] } : {}),
  })
