/**
 * The suites of the Prisma adapter on PostgreSQL, with their coverage (see postgres-container.mjs).
 */
import { spawnSync } from "node:child_process"
import { withPostgres } from "./postgres-container.mjs"

await withPostgres((url) => {
  const run = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.postgres.config.ts", ...process.argv.slice(2)],
    { stdio: "inherit", env: { ...process.env, TEST_DATABASE_URL: url } },
  )
  process.exitCode = run.status ?? 1
})
