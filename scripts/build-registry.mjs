#!/usr/bin/env node

// Writes registry.json from the layers in src/ (pnpm run registry). The shadcn CLI copies each file to
// `target`, so the relative imports between model/, core/ and react/ keep working in the user's project.
import { execFileSync } from "node:child_process"
import { readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const UI_SDK = "0.1.0-beta.26"
const prefix = "WAROL52/data-viewercn/"

const isSource = (name) => /\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)
const sources = (dir) =>
  readdirSync(join(root, dir))
    .filter(isSource)
    .sort()
    .map((name) => `${dir}/${name}`)

const core = (name) => ({ path: `src/core/${name}/${name}.ts`, folder: `core/${name}` })
const react = (name) => ({ path: `src/react/${name}`, folder: "react" })
const sdkCore = `@ui-sdk/core@${UI_SDK}`
const sdkReact = `@ui-sdk/react@${UI_SDK}`

const layout = (name, description, extra = [], dependsOn = []) => ({
  name: `data-viewercn-${name}`,
  description,
  dependencies: [sdkCore, sdkReact],
  registryDependencies: [`${prefix}data-viewercn-react`, ...dependsOn.map((d) => `${prefix}${d}`)],
  files: [core(name), react(`${name}.tsx`), ...extra],
})

const items = [
  {
    name: "data-viewercn-model",
    description:
      "Pure data layer: fields, q language, versioned URL state, engine, view models, view store, i18n. No dependency.",
    files: sources("src/model").map((path) => ({ path, folder: "model" })),
  },
  {
    name: "data-viewercn-react",
    description:
      "The viewer root, the URL state hook, toolbar, item detail and saved view tabs, on ui-sdk.",
    dependencies: [sdkCore, sdkReact, "react", "react-dom"],
    devDependencies: ["@types/react", "@types/react-dom"],
    registryDependencies: [`${prefix}data-viewercn-model`],
    files: [
      core("viewer"),
      ...["viewer.tsx", "use-view-state.ts", "toolbar.tsx", "detail.tsx", "view-tabs.tsx"].map(
        react,
      ),
    ],
  },
  {
    name: "data-viewercn-styles",
    description:
      "Default stylesheet of the layouts, over ui-sdk's web.css. Import it in the global stylesheet.",
    dependencies: [sdkCore],
    files: [{ path: "src/react/data-viewercn.css", folder: "react" }],
  },
  layout(
    "table",
    "Table layout: a ui-sdk grid with sortable headers, groups and cells edited in place.",
  ),
  layout("board", "Board layout: lanes of columns of cards moved between lists."),
  layout("roadmap", "Roadmap layout: bars on a time scale, moved and resized."),
  layout("chart", "Chart layout: SVG bar, line, area and pie charts with keyboard marks."),
  layout(
    "dashboard",
    "Dashboard layout: sections in rows, edited in place.",
    [],
    ["data-viewercn-chart"],
  ),
  {
    name: "data-viewercn",
    description: "Everything: the five layouts and the component that picks one from the URL.",
    registryDependencies: ["styles", "table", "board", "roadmap", "chart", "dashboard"].map(
      (n) => `${prefix}data-viewercn-${n}`,
    ),
    files: ["layouts.tsx", "index.ts"].map(react),
  },
]

const registry = {
  $schema: "https://ui.shadcn.com/schema/registry.json",
  name: "data-viewercn",
  homepage: "https://github.com/WAROL52/data-viewercn",
  items: items.map(({ files, ...item }) => ({
    ...item,
    type: "registry:file",
    files: files.map((f) => ({
      path: f.path,
      type: "registry:file",
      target: `~/data-viewercn/${f.folder}/${f.path.split("/").pop()}`,
    })),
  })),
}
writeFileSync(join(root, "registry.json"), `${JSON.stringify(registry, null, 2)}\n`)
execFileSync("npx", ["biome", "format", "--write", "registry.json"], { cwd: root, stdio: "ignore" })
console.log(`registry.json: ${items.length} items`)
