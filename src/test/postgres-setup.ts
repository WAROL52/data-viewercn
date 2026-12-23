/**
 * A database of its own on the PostgreSQL server of `TEST_DATABASE_URL`, for one run, then dropped:
 * nothing that was already there is touched.
 */
import { randomBytes } from "node:crypto"
import type { TestProject } from "vitest/node"
import { generate, prisma } from "./prisma-cli"

const CONFIG = ["--config", "prisma.postgres.config.ts"]

export default function setup(project: TestProject): () => void {
  const server = process.env.TEST_DATABASE_URL
  if (!server)
    throw new Error("TEST_DATABASE_URL is not set: run `pnpm run test:postgres`, which sets it")
  const name = `data_viewercn_test_${randomBytes(6).toString("hex")}`
  const url = new URL(server)
  url.pathname = `/${name}`
  const env = { TEST_DATABASE_URL: url.href }
  generate()
  // Text ordered by its code points, as the browser orders it, and every letter's case known.
  prisma(
    ["db", "execute", ...CONFIG, "--stdin"],
    { TEST_DATABASE_URL: server },
    `CREATE DATABASE "${name}" TEMPLATE template0 LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8';`,
  )
  prisma(["db", "push", ...CONFIG], env)
  project.provide("database", { provider: "postgresql", url: url.href })
  return () =>
    prisma(
      ["db", "execute", ...CONFIG, "--stdin"],
      { TEST_DATABASE_URL: server },
      `DROP DATABASE IF EXISTS "${name}" WITH (FORCE);`,
    )
}
