/** A Prisma client on a SQLite file, for the /prisma page and the tests of the adapter. */
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3"
import { PrismaClient } from "../generated/prisma/client.ts"

export const createClient = (url: string): PrismaClient =>
  new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) })
