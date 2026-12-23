#!/usr/bin/env node
/**
 * data-viewercn in a package of its own, in a pnpm monorepo whose application is on shadcn Base UI
 * (pnpm run test:monorepo). The workspace is written from `monorepo/`, the components are added by
 * the shadcn CLI as a person would, and the whole is typed, built, started on PostgreSQL and driven
 * in a browser.
 *
 * It needs the npm and shadcn registries, Docker (or TEST_DATABASE_URL) and agent-browser.
 * `--keep` leaves the workspace where it says.
 */
import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { withPostgres } from "../postgres-container.mjs"
import { checkInBrowser } from "./monorepo-browser.mjs"
import { readRegistry, root, SHADCN, writeLocalRegistry } from "./registry.mjs"

const WEB_PORT = Number(process.env.WEB_PORT ?? 47234)
const API_PORT = Number(process.env.API_PORT ?? 47231)
const keep = process.argv.includes("--keep")

/** Runs a command to its end; what it wrote is shown when it fails. */
function run(cwd, command, args, env = {}) {
  console.log(`  $ ${command} ${args.join(" ")}`)
  const done = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 600_000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...env },
  })
  if (done.status !== 0) {
    console.log(`${done.stdout}${done.stderr}`.slice(-6000))
    throw new Error(`${command} ${args.join(" ")} failed (${done.error ?? done.status})`)
  }
}

const shadcn = (cwd, ...items) =>
  run(cwd, "npx", ["--yes", SHADCN, "add", ...items, "--yes", "--overwrite"])

async function write(workspace) {
  await cp(join(root, "scripts/install/monorepo"), workspace, { recursive: true })
  // The strict options of this repository, but for what Next's template leaves out.
  const tsconfig = JSON.parse(await readFile(join(root, "tsconfig.base.json"), "utf8"))
  delete tsconfig.compilerOptions.allowImportingTsExtensions
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.lib = ["ES2022", "ESNext.Disposable", "DOM", "DOM.Iterable"]
  await writeFile(join(workspace, "tsconfig.base.json"), JSON.stringify(tsconfig, null, 2))
  // The theme of the playground, under the imports an application of a monorepo writes: each
  // package says itself where its classes are.
  const theme = await readFile(join(root, "playground/app/globals.css"), "utf8")
  const imports = [
    "@layer ui-sdk;",
    '@import "tailwindcss";',
    '@import "tw-animate-css";',
    '@import "shadcn/tailwind.css";',
    '@import "@acme/ui/styles.css";',
    '@import "@acme/data-views/styles.css";',
    "@custom-variant dark (@media (prefers-color-scheme: dark));",
  ]
  await writeFile(
    join(workspace, "apps/web/app/globals.css"),
    `${imports.join("\n")}\n\n${theme.slice(theme.indexOf("/* GitHub's colors"))}`,
  )
}

/** The components of each package, added as its owner would. */
async function add(workspace) {
  const registry = await writeLocalRegistry(await readRegistry(), join(workspace, ".registry"))
  run(workspace, "pnpm", ["install"])
  shadcn(join(workspace, "packages/ui"), "button", "dialog", "dropdown-menu")
  const views = join(workspace, "packages/data-views")
  shadcn(
    views,
    ...["data-viewercn", "data-viewercn-query", "data-viewercn-prisma"].map((n) => registry.get(n)),
  )
  run(workspace, "pnpm", ["install"])
  // The application's "@/" is not the package's: an import left as such would take its components.
  const left = []
  for (const file of await readdir(join(views, "src"), { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue
    if (/from "@\//.test(await readFile(join(views, "src", file), "utf8"))) left.push(file)
  }
  if (left.length) throw new Error(`imports of "@/" left in the package: ${left.join(", ")}`)
}

async function up(url, name) {
  for (let tries = 0; tries < 150; tries++) {
    const answered = await fetch(url, { signal: AbortSignal.timeout(2000) }).then(
      () => true,
      () => false,
    )
    if (answered) return
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`${name} did not answer on ${url}`)
}

const taken = (port) =>
  fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(2000) }).then(
    () => true,
    () => false,
  )

async function serve(workspace, database) {
  for (const port of [WEB_PORT, API_PORT])
    if (await taken(port)) throw new Error(`port ${port} is already in use`)
  const servers = []
  const start = (folder, args, env) =>
    servers.push(
      spawn("pnpm", args, {
        cwd: join(workspace, folder),
        stdio: "inherit",
        detached: true,
        env: { ...process.env, ...env },
      }),
    )
  const stop = () => {
    for (const server of servers) {
      try {
        process.kill(-server.pid)
      } catch {
        // Already gone.
      }
    }
  }
  try {
    start("apps/server", ["start"], { DATABASE_URL: database, PORT: String(API_PORT) })
    await up(`http://127.0.0.1:${API_PORT}/issues/fields`, "the API")
    start("apps/web", ["exec", "next", "start", "-p", String(WEB_PORT)], {})
    await up(`http://localhost:${WEB_PORT}`, "the application")
  } catch (error) {
    stop()
    throw error
  }
  return { web: `http://localhost:${WEB_PORT}`, api: `http://127.0.0.1:${API_PORT}`, stop }
}

const workspace = await mkdtemp(join(tmpdir(), "data-viewercn-monorepo-"))
let failed = 1
try {
  console.log(`1. A workspace in ${workspace}`)
  await write(workspace)
  console.log("2. The components, by the shadcn CLI, in their packages")
  await add(workspace)
  await withPostgres(async (given) => {
    // A database of this run, on whatever server was given.
    const database = new URL(given)
    database.pathname = `/data_viewercn_monorepo_${randomBytes(4).toString("hex")}`
    const env = { DATABASE_URL: database.href }
    console.log("3. The schema, the types, the build")
    run(join(workspace, "apps/server"), "pnpm", ["run", "generate"], env)
    run(join(workspace, "apps/server"), "pnpm", ["run", "db"], env)
    run(workspace, "pnpm", ["-r", "run", "typecheck"])
    run(join(workspace, "apps/web"), "pnpm", ["run", "build"], {
      API_URL: `http://127.0.0.1:${API_PORT}`,
    })
    console.log("4. In a browser")
    const servers = await serve(workspace, database.href)
    try {
      failed = await checkInBrowser(servers)
    } finally {
      servers.stop()
    }
  })
} finally {
  if (keep) console.log(`kept: ${workspace}`)
  else await rm(workspace, { recursive: true, force: true })
}
console.log(failed ? "\nMonorepo test failed." : "\nMonorepo test passed.")
process.exitCode = failed ? 1 : 0
