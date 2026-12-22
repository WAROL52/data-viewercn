#!/usr/bin/env node
/**
 * Scores the static site with Lighthouse: each layout of the demo, then the builder.
 *
 *   node scripts/lighthouse.mjs <mobile|desktop> <label>=<site/out> [<label>=<site/out>…]
 *
 * Each build is served on its own port and measured in turn, so that a slow machine weighs on all
 * of them alike. It prints the median of the runs as a Markdown table, also added to the summary of
 * a GitHub job. It reports and does not fail: a score moves by a few points from a run to the next.
 * A page that a build does not have shows a dash.
 */
import { execFile } from "node:child_process"
import { appendFileSync, createReadStream, existsSync, readFileSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { extname, join, normalize, resolve } from "node:path"
import { promisify } from "node:util"
import { createGzip } from "node:zlib"

const LIGHTHOUSE = "lighthouse@13.9.1"
const BASE_PATH = process.env.PAGES_BASE_PATH ?? "/data-viewercn"
const LAYOUTS = (process.env.LAYOUTS ?? "table,board,roadmap,chart,dashboard").split(",")
const PAGES = [
  ...LAYOUTS.map((layout) => ({ name: layout, path: `/?layout=${layout}` })),
  ...(process.env.LAYOUTS ? [] : [{ name: "builder", path: "/builder/" }]),
]
const RUNS = Number(process.env.RUNS ?? 3)
const PORT = 47240
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".txt": "text/plain",
  ".svg": "image/svg+xml",
}

const [mode, ...targets] = process.argv.slice(2)
if (!["mobile", "desktop"].includes(mode) || targets.length === 0) {
  console.error("Usage: node scripts/lighthouse.mjs <mobile|desktop> <label>=<dir>…")
  process.exit(2)
}

/** A static server that compresses, as GitHub Pages does. */
function serve(root, port) {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(request.url.split("?")[0]))
    let file = join(root, path.slice(BASE_PATH.length))
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html")
    if (!path.startsWith(`${BASE_PATH}/`) || !existsSync(file)) return response.writeHead(404).end()
    response.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "content-encoding": "gzip",
    })
    createReadStream(file).pipe(createGzip()).pipe(response)
  })
  return new Promise((done) => server.listen(port, () => done(server)))
}

async function measure(url) {
  const report = join(tmpdir(), "lighthouse.json")
  await promisify(execFile)("pnpm", [
    "dlx",
    LIGHTHOUSE,
    url,
    ...(mode === "desktop" ? ["--preset=desktop"] : []),
    "--output=json",
    `--output-path=${report}`,
    "--quiet",
    "--chrome-flags=--headless=new --no-sandbox",
  ])
  const { categories, audits } = JSON.parse(readFileSync(report, "utf8"))
  return {
    score: Math.round(categories.performance.score * 100),
    blocking: Math.round(audits["total-blocking-time"].numericValue),
    accessibility: Math.round(categories.accessibility.score * 100),
    practices: Math.round(categories["best-practices"].score * 100),
  }
}

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1]

const builds = []
for (const [index, target] of targets.entries()) {
  const [label, dir] = target.split("=")
  const root = resolve(dir)
  builds.push({ label, root, port: PORT + index, server: await serve(root, PORT + index) })
}

const columns = ["score", "blocking", "accessibility", "practices"]
const lines = [
  `### Lighthouse, ${mode} (median of ${RUNS})`,
  "",
  "| Page | Build | Performance | Blocking time (ms) | Accessibility | Best practices |",
  "| --- | --- | --- | --- | --- | --- |",
]
for (const { name, path } of PAGES) {
  const has = builds.map(({ root }) => existsSync(join(root, path.split("?")[0], "index.html")))
  const results = builds.map(() => [])
  for (let run = 0; run < RUNS; run++)
    for (const [index, { port }] of builds.entries())
      if (has[index])
        results[index].push(await measure(`http://localhost:${port}${BASE_PATH}${path}`))
  for (const [index, { label }] of builds.entries()) {
    const scores = columns.map((key) =>
      has[index] ? median(results[index].map((r) => r[key])) : "—",
    )
    const line = `| ${name} | ${label} | ${scores.join(" | ")} |`
    console.log(line)
    lines.push(line)
  }
}

for (const { server } of builds) server.close()
const table = `${lines.join("\n")}\n`
console.log(`\n${table}`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, table)
