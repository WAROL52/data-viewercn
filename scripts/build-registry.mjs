#!/usr/bin/env node

// Writes registry.json from the layers in src/ (pnpm run registry). The shadcn CLI copies each file to
// `target`, so the relative imports between model/, core/ and react/ keep working in the user's project.
// The React files also import shadcn components from "@/components/ui/": each item names the ones it
// uses as bare registry dependencies, which the CLI takes in the project's own style (ADR 0009).
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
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

/** The shadcn components a set of files imports. */
const shadcnOf = (files) => [
  ...new Set(
    files.flatMap((f) =>
      [...readFileSync(join(root, f.path), "utf8").matchAll(/from "@\/components\/ui\/([\w-]+)"/g)]
        .map((match) => match[1])
        .sort(),
    ),
  ),
]

const layout = (name, description, extra = [], dependsOn = []) => {
  const files = [core(name), react(`${name}.tsx`), ...extra]
  return {
    name: `data-viewercn-${name}`,
    description,
    dependencies: [
      sdkCore,
      sdkReact,
      ...(["board", "dashboard", "roadmap", "table"].includes(name) ? ["lucide-react"] : []),
      ...(name === "chart" ? ["echarts@6.1.0", "lucide-react"] : []),
    ],
    registryDependencies: [
      `${prefix}data-viewercn-react`,
      ...dependsOn.map((d) => `${prefix}${d}`),
      ...shadcnOf(files),
    ],
    files,
  }
}

const viewerFiles = [
  core("viewer"),
  core("view-tabs"),
  ...[
    "viewer.tsx",
    "use-view-state.ts",
    "view-header.tsx",
    "view-tabs.tsx",
    "filter-box.tsx",
    "toolbar.tsx",
    "detail.tsx",
    "page-status.tsx",
    "confirm.tsx",
    "download.ts",
    "row-menu.tsx",
    "group-line.tsx",
    "roadmap-menus.tsx",
    "menu-row.tsx",
    "use-menus.ts",
    "use-fill-height.ts",
    "choices.tsx",
    "popups.ts",
    "use-virtual-rows.ts",
    "use-when-seen.ts",
    "layout-icons.ts",
  ].map(react),
]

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
      "The viewer root, the URL state hook, view header, saved view tabs, filter bar and item detail, with shadcn components on ui-sdk.",
    dependencies: [
      sdkCore,
      sdkReact,
      // What the shadcn components import; some of them don't declare it.
      "class-variance-authority",
      "cn",
      "lucide-react",
      "react",
      "react-dom",
    ],
    devDependencies: ["@types/react", "@types/react-dom"],
    registryDependencies: [`${prefix}data-viewercn-model`, ...shadcnOf(viewerFiles)],
    files: viewerFiles,
  },
  {
    name: "data-viewercn-styles",
    description:
      "The look of the layouts, in your shadcn theme's colors. Import it in the global stylesheet.",
    files: [{ path: "src/react/data-viewercn.css", folder: "react" }],
  },
  layout(
    "table",
    "Table layout: a ui-sdk grid with sortable headers, column menus, groups and cells edited in place.",
    [react("column-menu.tsx")],
  ),
  layout("board", "Board layout: lanes of columns of cards moved between lists.", [
    react("board-column.tsx"),
    react("board-more.tsx"),
    react("board-reveal.tsx"),
  ]),
  layout("roadmap", "Roadmap layout: bars on a time scale, moved and resized.", [
    react("calendar-editor.tsx"),
    react("roadmap-scroll.ts"),
    react("roadmap-markers.tsx"),
  ]),
  layout("chart", "Chart layout: ECharts bar, line, area and pie charts, configured beside them.", [
    react("chart-echarts.tsx"),
    react("chart-engine.ts"),
    react("chart-shapes.ts"),
    react("chart-variants.ts"),
    react("chart-styles.ts"),
    react("chart-layout.ts"),
    react("chart-export.ts"),
    react("chart-option.ts"),
    react("chart-menu.tsx"),
  ]),
  layout(
    "dashboard",
    "Dashboard layout: sections of places, each holding a view of its own.",
    [react("dashboard-block.tsx"), react("view-body.tsx"), react("use-stored-dashboard.ts")],
    ["table", "board", "roadmap", "chart", "slice-panel"].map((n) => `data-viewercn-${n}`),
  ),
  {
    name: "data-viewercn-actions",
    description:
      "Buttons for the view header: copy the link, export CSV or JSON, full screen, and reset, export or import the dashboard.",
    dependencies: [sdkCore, sdkReact, "lucide-react"],
    registryDependencies: [
      `${prefix}data-viewercn-react`,
      `${prefix}data-viewercn-styles`,
      ...shadcnOf([react("view-actions.tsx")]),
    ],
    files: [react("view-actions.tsx")],
  },
  {
    name: "data-viewercn-query",
    description:
      "For items a server sends a page at a time: useServerView, over TanStack Query, gives the viewer its result.",
    dependencies: [sdkCore, sdkReact, "@tanstack/react-query", "react"],
    registryDependencies: [`${prefix}data-viewercn-react`],
    files: [react("use-server-view.ts"), react("use-column-pages.ts")],
  },
  {
    name: "data-viewercn-prisma",
    description:
      "Server side: the source of a view over a Prisma model. A zod schema says what may leave; filter, sort, pages and counts are made by the database.",
    dependencies: ["zod"],
    registryDependencies: [`${prefix}data-viewercn-model`],
    files: sources("src/server").map((path) => ({ path, folder: "server" })),
  },
  {
    name: "data-viewercn-slice-panel",
    description: 'The side panel of "Slice by": the values of a field with their counts.',
    dependencies: [sdkCore, sdkReact, "lucide-react"],
    registryDependencies: [`${prefix}data-viewercn-react`, ...shadcnOf([react("slice-panel.tsx")])],
    files: [react("slice-panel.tsx")],
  },
  {
    name: "data-viewercn",
    description: "Everything: the five layouts and the component that picks one from the URL.",
    registryDependencies: [
      "styles",
      "table",
      "board",
      "roadmap",
      "chart",
      "dashboard",
      "slice-panel",
      "actions",
    ].map((n) => `${prefix}data-viewercn-${n}`),
    files: ["layouts.tsx", "index.ts"].map(react),
  },
]

// A project compiles the copies as they are: not all of them allow ".ts" in an import.
for (const { path } of items.flatMap((item) => item.files)) {
  if (/(from |import\(|import )"\.\.?\/[^"]+\.tsx?"/.test(readFileSync(join(root, path), "utf8"))) {
    throw new Error(`${path}: import without the .ts or .tsx extension`)
  }
}

/**
 * The CLI rewrites "@/…" to the aliases of the project for every type of file but registry:file,
 * which it copies as it is. A package of a monorepo has aliases of its own, so what imports "@/…"
 * is a component; the rest stays a file, kept to the byte.
 */
const typeOf = (path) =>
  /from "@\//.test(readFileSync(join(root, path), "utf8")) ? "registry:component" : "registry:file"

/** What the CLI says once an item is added. */
const NOTES = [
  "data-viewercn needs shadcn on UI SDK (shadcn init -b ui-sdk); Base UI (-b base) does not compile.",
  "Import data-viewercn/react/data-viewercn.css in your global stylesheet.",
  "Documentation: https://warol52.github.io/data-viewercn/",
].join("\n")

const registry = {
  $schema: "https://ui.shadcn.com/schema/registry.json",
  name: "data-viewercn",
  homepage: "https://github.com/WAROL52/data-viewercn",
  items: items.map(({ files, ...item }) => ({
    ...item,
    type: "registry:file",
    // On the item every other one needs, so that it is said once.
    ...(item.name === "data-viewercn-react" ? { docs: NOTES } : {}),
    files: files.map((f) => ({
      path: f.path,
      type: typeOf(f.path),
      // Without "~/", the CLI puts it under src/ in a project that has one, where "@/" points.
      target: `data-viewercn/${f.folder}/${f.path.split("/").pop()}`,
    })),
  })),
}
writeFileSync(join(root, "registry.json"), `${JSON.stringify(registry, null, 2)}\n`)
execFileSync("npx", ["biome", "format", "--write", "registry.json"], { cwd: root, stdio: "ignore" })
console.log(`registry.json: ${items.length} items`)
