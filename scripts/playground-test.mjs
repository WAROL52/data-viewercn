// Builds the playground, starts it, checks the server-rendered routes without JavaScript, stops it.

import assert from "node:assert/strict"
import { startPlayground } from "./playground-server.mjs"

const { base, stop } = await startPlayground()

const get = async (path) =>
  (await fetch(base + path, { signal: AbortSignal.timeout(15000) })).text()
const rows = (html) => (html.match(/role="row"/g) ?? []).length - 1

try {
  const checks = {
    "/ssr renders every item": async () => assert.equal(rows(await get("/ssr")), 8),
    "/ssr filters with q": async () => assert.equal(rows(await get("/ssr?q=status%3ATodo")), 4),
    "/ssr names the grid": async () => assert.match(await get("/ssr"), /role="grid"/),
    "/ssr board layout": async () =>
      assert.match(await get("/ssr?layout=board"), /class="dv-board"/),
    "/ssr chart layout": async () => assert.match(await get("/ssr?layout=chart"), /<svg/),
    "/ssr item detail": async () => assert.match(await get("/ssr?item=2"), /role="dialog"/),
    "/csr is client-only": async () => assert.match(await get("/csr"), /Loading…/),
    "/hybrid is server-rendered": async () => assert.match(await get("/hybrid"), /role="grid"/),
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
