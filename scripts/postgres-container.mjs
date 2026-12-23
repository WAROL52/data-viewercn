/**
 * The PostgreSQL of the tests: the server `TEST_DATABASE_URL` names (as in CI), or a container of
 * its own, removed afterwards.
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

export async function withPostgres(use) {
  const given = process.env.TEST_DATABASE_URL
  if (given) return use(given)
  // The script outlives a Ctrl-C, to remove its server.
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {})
  start()
  try {
    await ready()
    return await use(`postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres`)
  } finally {
    docker("rm", "--force", "--volumes", CONTAINER)
  }
}
