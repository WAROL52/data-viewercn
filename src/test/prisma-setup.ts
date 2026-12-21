/** Generates the Prisma client and an empty SQLite database for the tests of the adapter. */
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestProject } from "vitest/node"

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string
  }
}

export default function setup(project: TestProject): () => void {
  const folder = mkdtempSync(join(tmpdir(), "data-viewercn-prisma-"))
  const url = `file:${join(folder, "test.db")}`
  const prisma = (...args: string[]): void => {
    execFileSync("pnpm", ["exec", "prisma", ...args], {
      cwd: join(import.meta.dirname, "../../playground"),
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
    })
  }
  prisma("generate")
  prisma("db", "push")
  project.provide("databaseUrl", url)
  return () => rmSync(folder, { recursive: true, force: true })
}
