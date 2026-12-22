/**
 * The code the guide writes compiles, against the package itself, for every kind of answers. What it
 * imports is also shipped by the items it says to install.
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_PROJECT, type Layout, type Project } from "../project"
import { INITIAL, setLocale, setMessage } from "../state"
import { DEFAULT_FIELDS, fieldsFile } from "./fields"
import { itemsFor, shippedBy } from "./items"
import { serverFiles } from "./server"
import { viewerFile } from "./viewer"

const root = path.resolve(import.meta.dirname, "../../..")
const french = setMessage(setLocale(INITIAL, "fr"), "layout.board", "Colonnes")

const LAYOUTS: Layout[][] = [
  ["table"],
  ["board"],
  ["roadmap", "chart"],
  ["table", "board", "roadmap", "chart"],
  ["dashboard"],
  ["table", "dashboard"],
  ["table", "board", "roadmap", "chart", "dashboard"],
]

const answers: Project[] = LAYOUTS.flatMap((layouts) =>
  (["next", "vite"] as const).flatMap((framework) =>
    [false, true].map((extra) => ({
      ...DEFAULT_PROJECT,
      framework,
      layouts,
      slice: extra,
      actions: extra,
      savedViews: extra,
    })),
  ),
).concat(
  (["i18next", "next-intl"] as const).map((i18n) => ({ ...DEFAULT_PROJECT, i18n })),
  LAYOUTS.map((layouts) => ({
    ...DEFAULT_PROJECT,
    layouts,
    prisma: true,
    actions: true,
    savedViews: true,
    slice: true,
  })),
)

describe("the generated code", () => {
  it("imports only what the named items ship", () => {
    for (const project of answers) {
      const shipped = shippedBy(itemsFor(project))
      const sources = [
        viewerFile(project, french),
        fieldsFile(DEFAULT_FIELDS),
        ...(project.prisma ? serverFiles(project, DEFAULT_FIELDS).map((f) => f.code) : []),
      ].join("\n")
      for (const [, imported] of sources.matchAll(/from "@\/data-viewercn\/([\w/-]+)"/g))
        expect(shipped, `${JSON.stringify(project)} imports ${imported}`).toContain(imported)
    }
  })

  it("compiles", { timeout: 120_000 }, () => {
    // Inside the repository, so that packages resolve as they do for it.
    const out = path.join(root, "node_modules/.cache/builder-generated")
    rmSync(out, { recursive: true, force: true })
    const write = (file: string, code: string) => {
      mkdirSync(path.dirname(path.join(out, file)), { recursive: true })
      writeFileSync(path.join(out, file), code)
    }
    write("lib/fields.ts", fieldsFile(DEFAULT_FIELDS))
    for (const [i, project] of answers.entries())
      write(`views/${i}.tsx`, viewerFile(project, i % 2 ? french : INITIAL))
    // The server's files say the same for every answer: once for Next, once without.
    for (const framework of ["next", "vite"] as const)
      for (const file of serverFiles(
        { ...DEFAULT_PROJECT, framework, prisma: true },
        DEFAULT_FIELDS,
      ))
        write(file.path.replace(/^src\//, ""), file.code)
    write("components/issues.tsx", viewerFile({ ...DEFAULT_PROJECT, prisma: true }, INITIAL))
    // Libraries the reader brings, which this repository does not have.
    write(
      "ambient.d.ts",
      'declare module "i18next" {\n  const i18n: { exists(key: string): boolean; t(key: string, params?: object): string }\n  export default i18n\n}\ndeclare module "next-intl" {\n  export function useTranslations(namespace: string): { (key: string, params?: object): string; has(key: string): boolean }\n}\n',
    )
    write(
      "tsconfig.json",
      JSON.stringify({
        extends: path.join(root, "tsconfig.base.json"),
        compilerOptions: {
          jsx: "react-jsx",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          types: [],
          paths: {
            "@/data-viewercn/*": [path.join(root, "src/*")],
            "@/components/ui/*": [path.join(root, "components/ui/*")],
            "@/components/issues": ["./components/issues"],
            "@/lib/*": ["./lib/*"],
            "next/navigation": [path.join(root, "site/node_modules/next/navigation")],
          },
        },
        include: ["**/*.ts", "**/*.tsx"],
      }),
    )
    let errors = ""
    try {
      execFileSync(path.join(root, "node_modules/.bin/tsc"), ["-p", out], { stdio: "pipe" })
    } catch (error) {
      errors = String((error as { stdout: Buffer }).stdout)
    }
    expect(errors).toBe("")
  })
})
