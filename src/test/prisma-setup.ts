/** Generates the Prisma client and an empty SQLite database for the tests of the adapter. */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestProject } from "vitest/node"
import { generate, prisma } from "./prisma-cli"

declare module "vitest" {
  interface ProvidedContext {
    database: { provider: "sqlite" | "postgresql"; url: string }
  }
}

export default function setup(project: TestProject): () => void {
  const folder = mkdtempSync(join(tmpdir(), "data-viewercn-prisma-"))
  const url = `file:${join(folder, "test.db")}`
  generate()
  prisma(["db", "push"], { DATABASE_URL: url })
  project.provide("database", { provider: "sqlite", url })
  return () => rmSync(folder, { recursive: true, force: true })
}
