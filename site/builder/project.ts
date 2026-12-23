/** What the guide needs to know of the project it is written for. */
import { z } from "zod"

export const LAYOUTS = ["table", "board", "roadmap", "chart", "dashboard"] as const
export type Layout = (typeof LAYOUTS)[number]

const choice = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).catch(values[0] as T[number])

const project = z.object({
  framework: choice(["next", "vite"]),
  srcDir: z.boolean().catch(true),
  /** In the application, or in a package of its own of a monorepo, with its own shadcn. */
  placement: choice(["app", "package"]),
  prisma: z.boolean().catch(false),
  manager: choice(["pnpm", "npm", "yarn", "bun"]),
  /** What the project has of shadcn: on UI SDK as needed, none yet, or on another base. */
  shadcn: choice(["none", "ui-sdk", "other"]),
  layouts: z
    .array(z.enum(LAYOUTS))
    .min(1)
    .catch([...LAYOUTS]),
  slice: z.boolean().catch(false),
  actions: z.boolean().catch(false),
  savedViews: z.boolean().catch(false),
  i18n: choice(["none", "i18next", "next-intl"]),
  /** How the project turns dark: shadcn's `.dark` class, or the system's preference. */
  dark: choice(["class", "media"]),
})
export type Project = z.infer<typeof project>

/** Anything, stored or imported, read as answers: what is missing or wrong takes its default. */
export const readProject = (data: unknown): Project => {
  const read = project.parse(typeof data === "object" && data !== null ? data : {})
  // In the order the package shows them, each once.
  return { ...read, layouts: LAYOUTS.filter((layout) => read.layouts.includes(layout)) }
}

export const DEFAULT_PROJECT: Project = readProject({})
