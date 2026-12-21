// Builds the playground and serves it for a test, on a port nothing else is using.
import { spawn, spawnSync } from "node:child_process"

export async function startPlayground() {
  const port = Number(process.env.PLAYGROUND_PORT ?? 47231)
  const base = `http://localhost:${port}`
  const up = () =>
    fetch(base, { signal: AbortSignal.timeout(2000) }).then(
      () => true,
      () => false,
    )
  if (await up()) {
    console.error(`Port ${port} is already in use: stop that server or set PLAYGROUND_PORT.`)
    process.exit(1)
  }
  const build = spawnSync("pnpm", ["--filter", "data-viewercn-playground", "build"], {
    stdio: "inherit",
  })
  if (build.status !== 0) process.exit(build.status ?? 1)
  const server = spawn(
    "pnpm",
    ["--filter", "data-viewercn-playground", "exec", "next", "start", "-p", String(port)],
    { stdio: "ignore", detached: true },
  )
  const stop = () => process.kill(-server.pid)
  for (let i = 0; !(await up()); i++) {
    if (i > 50) {
      stop()
      throw new Error(`The playground did not answer on ${base}.`)
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  return { base, stop }
}
