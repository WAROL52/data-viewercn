#!/usr/bin/env node
// Test d'installation des items de registry.json dans un projet vide (npm run test:install).
//
// Pour chaque item, le CLI shadcn installe l'item depuis un registry local (ce dépôt), puis tsc
// compile le résultat. Les registryDependencies internes (`data-viewercn/<item>`) sont servies
// depuis le même registre local : le test ne contacte que le registre npm (via shadcn et ses
// `dependencies`).
//
// Option : `--item <nom>` n'installe qu'un seul item.

import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)
const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const SHADCN = "shadcn@4.24.1"
const SCHEMA_ITEM = "https://ui.shadcn.com/schema/registry-item.json"
const PREFIXE = "WAROL52/data-viewercn/"
const seul = process.argv.includes("--item")
  ? process.argv[process.argv.indexOf("--item") + 1]
  : null

const echecs = []
function verifier(condition, message) {
  if (condition) console.log(`  ok    ${message}`)
  else {
    console.log(`  ECHEC ${message}`)
    echecs.push(message)
  }
}

async function lancer(commande, args, cwd) {
  const npx = process.platform === "win32" && commande === "npx" ? "npx.cmd" : commande
  try {
    const { stdout, stderr } = await execFileAsync(npx, args, {
      cwd,
      timeout: 300_000,
      maxBuffer: 32 * 1024 * 1024,
    })
    return { code: 0, sortie: stdout + stderr }
  } catch (erreur) {
    return {
      code: typeof erreur.code === "number" ? erreur.code : 1,
      sortie: `${erreur.stdout ?? ""}${erreur.stderr ?? ""}${erreur.message}`,
    }
  }
}

const registre = JSON.parse(await readFile(join(racine, "registry.json"), "utf8"))
const items = registre.items.filter((i) => seul === null || i.name === seul)
if (items.length === 0) throw new Error(`no item to install (${seul ?? "registry is empty"})`)

console.log("1. Registry")
for (const item of items) {
  for (const f of item.files) {
    const existe = await readFile(join(racine, f.path), "utf8").then(
      () => true,
      () => false,
    )
    verifier(existe, `${item.name}: ${f.path} exists`)
  }
  for (const dep of item.registryDependencies ?? []) {
    const nom = dep.startsWith(PREFIXE) ? dep.slice(PREFIXE.length) : null
    // A name without a slash is a shadcn component; the installation below fetches it.
    verifier(
      nom === null ? !dep.includes("/") : registre.items.some((i) => i.name === nom),
      `${item.name}: registry dependency ${dep} resolves`,
    )
  }
}

async function ecrireRegistreLocal(dossier) {
  const chemins = new Map()
  await mkdir(dossier, { recursive: true })
  for (const item of registre.items) chemins.set(item.name, join(dossier, `${item.name}.json`))
  for (const item of registre.items) {
    const fichiers = await Promise.all(
      item.files.map(async (f) => ({
        ...f,
        content: await readFile(join(racine, f.path), "utf8"),
      })),
    )
    const dependances = (item.registryDependencies ?? []).map((d) =>
      // Anything else is a shadcn component, which the CLI fetches from its own registry.
      d.startsWith(PREFIXE) ? chemins.get(d.slice(PREFIXE.length)) : d,
    )
    const contenu = {
      $schema: SCHEMA_ITEM,
      name: item.name,
      type: item.type,
      dependencies: item.dependencies ?? [],
      devDependencies: item.devDependencies ?? [],
      registryDependencies: dependances,
      files: fichiers,
    }
    await writeFile(chemins.get(item.name), JSON.stringify(contenu, null, 2))
  }
  return chemins
}

// "flat": files at the root of the project; "src": the layout of the Next and Vite templates.
async function creerProjetVide(dossier, disposition) {
  const base = disposition === "src" ? "src" : "."
  await mkdir(join(dossier, base), { recursive: true })
  await writeFile(
    join(dossier, "package.json"),
    JSON.stringify({ name: "projet-vide", private: true, type: "module" }, null, 2),
  )
  // A shadcn project on UI SDK, as `shadcn init --base ui-sdk` makes one.
  const components = JSON.parse(await readFile(join(racine, "components.json"), "utf8"))
  components.rsc = false
  components.tailwind.css = join(base, "app.css")
  await writeFile(join(dossier, "components.json"), JSON.stringify(components, null, 2))
  await writeFile(join(dossier, base, "app.css"), '@import "tailwindcss";\n')
  // What tells the CLI a project keeps its code under src/.
  if (disposition === "src") await writeFile(join(dossier, "vite.config.ts"), "export default {}\n")
  // The same strict options as this repository (tsconfig.base.json), with React's JSX.
  const tsconfig = JSON.parse(await readFile(join(racine, "tsconfig.base.json"), "utf8"))
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.types = []
  tsconfig.compilerOptions.paths = { "@/*": [`./${base}/*`] }
  // Next's template does not set it: the copies must compile without.
  delete tsconfig.compilerOptions.allowImportingTsExtensions
  tsconfig.compilerOptions.lib = ["ES2022", "ESNext.Disposable", "DOM", "DOM.Iterable"]
  tsconfig.include = [`${base}/**/*.ts`, `${base}/**/*.tsx`]
  await writeFile(join(dossier, "tsconfig.json"), JSON.stringify(tsconfig, null, 2))
}

const racineTemporaire = await mkdtemp(join(tmpdir(), "data-viewercn-installation-"))
try {
  const chemins = await ecrireRegistreLocal(join(racineTemporaire, "registre"))
  // Every item as the templates lay a project out; the whole of it also without src/.
  const essais = items.flatMap((item) =>
    (item.name === "data-viewercn" || seul !== null ? ["src", "flat"] : ["src"]).map(
      (disposition) => ({ item, disposition }),
    ),
  )
  for (const { item, disposition } of essais) {
    console.log(`2. Installing ${item.name} (${disposition})`)
    const dossier = join(racineTemporaire, `projet-${item.name}-${disposition}`)
    await mkdir(dossier)
    await creerProjetVide(dossier, disposition)
    const installation = await lancer(
      "npx",
      ["--yes", SHADCN, "add", chemins.get(item.name), "--yes", "--overwrite"],
      dossier,
    )
    verifier(installation.code === 0, `shadcn add ${SHADCN} ${item.name} finishes without error`)
    if (installation.code !== 0) console.log(installation.sortie.slice(-2000))

    for (const f of item.files) {
      const cible = join(disposition === "src" ? "src" : ".", f.target)
      const installe = await readFile(join(dossier, cible), "utf8").catch(() => null)
      const attendu = await readFile(join(racine, f.path), "utf8")
      // What the CLI transforms loses its header: the directive, without React Server Components,
      // and a comment above the first import.
      const nu = (texte) =>
        f.type === "registry:file"
          ? texte
          : texte?.replace(/^\s*("use client"\n+)?(\/\*\*[\s\S]*?\*\/\n)?\s*/, "")
      verifier(nu(installe) === nu(attendu), `${cible} is installed with the registry content`)
    }

    // A stylesheet has nothing for tsc to compile.
    if (item.files.every((f) => f.path.endsWith(".css"))) continue

    const tsc = join(racine, "node_modules/typescript/bin/tsc")
    const compilation = await lancer(
      process.execPath,
      [tsc, "-p", "tsconfig.json", "--noEmit"],
      dossier,
    )
    verifier(compilation.code === 0, `${item.name}: tsc compiles the installed project`)
    if (compilation.code !== 0) console.log(compilation.sortie.slice(-2000))
  }
} finally {
  await rm(racineTemporaire, { recursive: true, force: true })
}

if (echecs.length > 0) {
  console.log(`\nInstallation test failed: ${echecs.length} check(s).`)
  process.exit(1)
}
console.log("\nInstallation test passed.")
