/** The Prisma CLI of the playground, which holds the schemas of the tests. */
import { execFileSync } from "node:child_process"
import { join } from "node:path"

export function prisma(args: string[], env: Record<string, string> = {}, input?: string): void {
  execFileSync("pnpm", ["exec", "prisma", ...args], {
    cwd: join(import.meta.dirname, "../../playground"),
    env: { ...process.env, ...env },
    stdio: "pipe",
    ...(input === undefined ? {} : { input }),
  })
}

/** Both clients: the suites import the two, whichever database they run on. */
export function generate(): void {
  prisma(["generate"])
  prisma(["generate", "--config", "prisma.postgres.config.ts"])
}
