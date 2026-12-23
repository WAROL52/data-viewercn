/** This repository's registry, written to a folder as the shadcn CLI reads one. */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
export const SHADCN = "shadcn@4.24.1"
export const PREFIX = "WAROL52/data-viewercn/"
const ITEM_SCHEMA = "https://ui.shadcn.com/schema/registry-item.json"

export const readRegistry = async () =>
  JSON.parse(await readFile(join(root, "registry.json"), "utf8"))

/** Each item as a file, its internal registry dependencies pointing at the others. */
export async function writeLocalRegistry(registry, directory) {
  await mkdir(directory, { recursive: true })
  const paths = new Map(
    registry.items.map((item) => [item.name, join(directory, `${item.name}.json`)]),
  )
  for (const item of registry.items) {
    const files = await Promise.all(
      item.files.map(async (f) => ({ ...f, content: await readFile(join(root, f.path), "utf8") })),
    )
    // Anything else is a shadcn component, which the CLI fetches from its own registry.
    const registryDependencies = (item.registryDependencies ?? []).map((d) =>
      d.startsWith(PREFIX) ? paths.get(d.slice(PREFIX.length)) : d,
    )
    const content = {
      $schema: ITEM_SCHEMA,
      name: item.name,
      type: item.type,
      dependencies: item.dependencies ?? [],
      devDependencies: item.devDependencies ?? [],
      registryDependencies,
      files,
    }
    await writeFile(paths.get(item.name), JSON.stringify(content, null, 2))
  }
  return paths
}
