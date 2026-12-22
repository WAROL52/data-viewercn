/** A Prisma client on PostgreSQL, for the tests of the adapter. */
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../../generated/prisma-postgres/client.ts"

export const createClient = (url: string): PrismaClient =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
