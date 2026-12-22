/**
 * The registry items a project needs, and what they ship. Read from registry.json: no list is
 * copied here.
 */
import registry from "../../../registry.json"
import { LAYOUTS, type Project } from "../project"

export const PREFIX = "WAROL52/data-viewercn/"
const ALL = "data-viewercn"

interface Item {
  name: string
  registryDependencies?: string[]
  files?: { target: string }[]
}

const byName = new Map((registry.items as Item[]).map((item) => [item.name, item]))

/** The item and every item of the registry it brings. */
function closure(name: string, seen = new Set<string>()): Set<string> {
  if (seen.has(name)) return seen
  seen.add(name)
  for (const dependency of byName.get(name)?.registryDependencies ?? [])
    if (dependency.startsWith(PREFIX)) closure(dependency.slice(PREFIX.length), seen)
  return seen
}

export function itemsFor(project: Project): string[] {
  const server = project.prisma ? [`${ALL}-prisma`, `${ALL}-query`] : []
  // Every layout: the one item that also has the component picking one from the URL.
  if (project.layouts.length === LAYOUTS.length) return [ALL, ...server]
  const wanted = [
    ...project.layouts.map((layout) => `${ALL}-${layout}`),
    ...(project.slice ? [`${ALL}-slice-panel`] : []),
    ...(project.actions ? [`${ALL}-actions`] : []),
    `${ALL}-styles`,
  ]
  return [
    ...wanted.filter((item) => !wanted.some((other) => other !== item && closure(other).has(item))),
    ...server,
  ]
}

/** The modules those items copy into a project, as they are imported: `react/table`. */
export function shippedBy(items: string[]): Set<string> {
  const all = new Set(items.flatMap((item) => [...closure(item)]))
  return new Set(
    registry.items
      .filter((item) => all.has(item.name))
      .flatMap((item) => item.files)
      .map((file) => file.target.replace(/^data-viewercn\//, "").replace(/\.tsx?$/, "")),
  )
}
