// Builds the playground, starts it, checks the server-rendered routes without JavaScript, stops it.

import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"

const PORT = Number(process.env.PLAYGROUND_PORT ?? 47231)
const base = `http://localhost:${PORT}`

const build = spawnSync("pnpm", ["--filter", "data-viewercn-playground", "build"], {
  stdio: "inherit",
})
if (build.status !== 0) process.exit(build.status ?? 1)

const server = spawn(
  "pnpm",
  ["--filter", "data-viewercn-playground", "exec", "next", "start", "-p", String(PORT)],
  { stdio: "ignore", detached: true },
)
const stop = () => process.kill(-server.pid)

const get = async (path) =>
  (await fetch(base + path, { signal: AbortSignal.timeout(15000) })).text()
const rows = (html) => (html.match(/<tbody.*?<\/tbody>/s)?.[0].match(/<tr/g) ?? []).length

try {
  for (let i = 0; ; i++) {
    try {
      await get("/")
      break
    } catch (e) {
      if (i > 50) throw e
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  const checks = {
    "/ssr renders every item": async () => assert.equal(rows(await get("/ssr")), 8),
    "/ssr filters with q": async () => assert.equal(rows(await get("/ssr?q=status%3ATodo")), 4),
    "/ssr uses a GET form": async () => assert.match(await get("/ssr"), /<form[^>]*method="get"/),
    "/ssr board layout": async () =>
      assert.match(await get("/ssr?layout=board"), /class="dv-board"/),
    "/ssr chart layout": async () => assert.match(await get("/ssr?layout=chart"), /<svg/),
    "/ssr item detail": async () => assert.match(await get("/ssr?item=2"), /dv-detail/),
    "/csr is client-only": async () => assert.match(await get("/csr"), /Loading…/),
    "/hybrid is server-rendered": async () => assert.match(await get("/hybrid"), /dv-toolbar/),
  }
  let failed = 0
  for (const [name, fn] of Object.entries(checks)) {
    try {
      await fn()
      console.log(`  ok    ${name}`)
    } catch (e) {
      failed++
      console.log(`  FAIL  ${name}: ${e.message.split("\n")[0]}`)
    }
  }
  process.exitCode = failed ? 1 : 0
} finally {
  stop()
}
