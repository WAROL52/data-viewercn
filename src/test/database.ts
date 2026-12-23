/**
 * The database the adapter's suites run on: SQLite (`vitest.config.ts`) or PostgreSQL
 * (`vitest.postgres.config.ts`). What differs between the two is said here, and only here.
 */
import { inject } from "vitest"
import { createClient as sqlite } from "../../playground/prisma/client"
import { createClient as postgres } from "../../playground/prisma/postgres/client"

export const { provider, url } = inject("database")

/** The two clients have the same models and fields: the suites are typed on one of them. */
export const db =
  provider === "postgresql" ? (postgres(url) as unknown as ReturnType<typeof sqlite>) : sqlite(url)

/** What a source of this database is created with, besides what a suite asks. */
export const dialect: { mode?: "insensitive" } =
  provider === "postgresql" ? { mode: "insensitive" } : {}
