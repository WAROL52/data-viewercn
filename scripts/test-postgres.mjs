/**
 * The suites of the Prisma adapter on PostgreSQL, with their coverage. Starts a server of its own
 * in Docker and removes it, unless `TEST_DATABASE_URL` names one (as in CI).
 */
import { execFileSync, spawnSync } from "node:child_process"

const CONTAINER = "data-viewercn-test-pg"
const PORT = 54329
const IMAGE = "postgres:18"

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim()

function start() {
  const state = docker("ps", "-a", "--filter", `name=^/${CONTAINER}$`, "--format", "{{.State}}")
  if (state === "running")
    throw new Error(`${CONTAINER} is already running: another run, or one to remove by hand`)
  if (state) docker("rm", CONTAINER)
  docker(
    ...["run", "--detach", "--name", CONTAINER, "--publish", `127.0.0.1:${PORT}:5432`],
    ...["--env", "POSTGRES_PASSWORD=postgres", "--tmpfs", "/var/lib/postgresql", IMAGE],
  )
}

async function ready() {
  for (let tries = 0; tries < 120; tries++) {
    // Over TCP: the server the image starts to set itself up listens on its socket only.
    const probe = spawnSync("docker", ["exec", CONTAINER, "pg_isready", "-h", "127.0.0.1"])
    if (probe.status === 0) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${CONTAINER} did not get ready in a minute`)
}

const given = process.env.TEST_DATABASE_URL
const url = given ?? `postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres`
// The script outlives a Ctrl-C, to remove its server.
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {})
if (!given) start()
try {
  if (!given) await ready()
  const run = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", "vitest.postgres.config.ts", ...process.argv.slice(2)],
    { stdio: "inherit", env: { ...process.env, TEST_DATABASE_URL: url } },
  )
  process.exitCode = run.status ?? 1
} finally {
  if (!given) docker("rm", "--force", "--volumes", CONTAINER)
}
