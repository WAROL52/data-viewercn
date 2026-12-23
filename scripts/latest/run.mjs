#!/usr/bin/env node
/**
 * The repository against the latest versions of what it stands on (pnpm run test:latest): a copy
 * of its tracked files asks for them, then plays `check`, the suites on PostgreSQL and the monorepo
 * scenario. The repository itself is not touched. See docs/update-policy.md.
 *
 * It needs what `test:monorepo` needs. `--keep` leaves the copy where it says.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { latestManifest, latestRef, summary, watched } from "./versions.mjs"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const STEPS = ["check", "test:postgres", "test:monorepo"]
const keep = process.argv.includes("--keep")

const read = async (file) => JSON.parse(await readFile(file, "utf8"))
const write = (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`)

const run = (cwd, args) =>
  spawnSync("pnpm", args, { cwd, stdio: "inherit", timeout: 1_800_000 }).status === 0

/** The files git knows, as they are on disk; new ones it doesn't ignore among them. */
async function copy(to) {
  const files = execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter((file) => file && file !== "HANDOFF.md")
  for (const file of files) await cp(join(root, file), join(to, file))
  // Biome reads what to leave out from a git repository.
  execFileSync("git", ["init", "-q"], { cwd: to })
  return files
}

/** The CLI of Prisma follows its client: its own `latest` tag names a major that isn't out. */
const tag = (name) =>
  execFileSync("pnpm", ["view", name, "dist-tags.latest"], { cwd: root, encoding: "utf8" }).trim()

async function ask(directory, files, pins) {
  for (const file of files.filter((f) => basename(f) === "package.json"))
    await write(join(directory, file), latestManifest(await read(join(directory, file)), pins))
  // What the shadcn CLI installs with an item, and the CLI itself.
  const registry = await read(join(directory, "registry.json"))
  for (const item of registry.items)
    if (item.dependencies) item.dependencies = item.dependencies.map(latestRef)
  await write(join(directory, "registry.json"), registry)
  const helper = join(directory, "scripts/install/registry.mjs")
  const source = await readFile(helper, "utf8")
  const changed = source.replace(/"shadcn@[\d.]+"/, '"shadcn@latest"')
  if (changed === source) throw new Error("the shadcn version was not found")
  await writeFile(helper, changed)
}

/** What was rewritten, laid out as `check` expects it. */
const rewritten = (files) => [
  ...files.filter((file) => basename(file) === "package.json"),
  "registry.json",
]

/** What was resolved, of what is watched, anywhere in the workspace. */
function versions(directory) {
  const projects = JSON.parse(
    execFileSync("pnpm", ["-r", "list", "--depth", "0", "--json"], {
      cwd: directory,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }),
  )
  const found = new Map()
  for (const project of projects)
    for (const block of [project.dependencies, project.devDependencies])
      for (const [name, { version }] of Object.entries(block ?? {}))
        if (watched(name)) found.set(name, [...new Set([...(found.get(name) ?? []), version])])
  return found
}

const directory = await mkdtemp(join(tmpdir(), "data-viewercn-latest-"))
const results = []
let resolved = new Map()
const pins = { prisma: tag("@prisma/client") }
const notes = [`The \`latest\` tag of \`prisma\` is ${tag("prisma")}.`]
try {
  console.log(`A copy in ${directory}`)
  const files = await copy(directory)
  await ask(directory, files, pins)
  const installed =
    run(directory, ["install", "--no-frozen-lockfile"]) &&
    run(directory, ["exec", "biome", "format", "--write", ...rewritten(files)])
  results.push(["install", installed])
  if (installed) {
    resolved = versions(directory)
    for (const step of STEPS) results.push([step, run(directory, ["run", step])])
  }
} finally {
  if (keep) console.log(`kept: ${directory}`)
  else await rm(directory, { recursive: true, force: true })
}
const text = summary(results, resolved, notes)
console.log(`\n${text}`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
process.exitCode = results.every(([, passed]) => passed) ? 0 : 1
