import { describe, expect, it } from "vitest"
import { shadcnCode } from "../preset"
import { DEFAULT_PROJECT, type Project } from "../project"
import {
  type BuilderState,
  choose,
  INITIAL,
  setData,
  setLocale,
  setProject,
  setStart,
  setTheme,
  setValue,
} from "../state"
import { guide, guideMarkdown } from "./guide"

const answers = (patch: Partial<Project>) => setProject(INITIAL, { ...DEFAULT_PROJECT, ...patch })
const all = (state = INITIAL): string =>
  guide(state)
    .flatMap((step) => [
      step.title,
      ...step.text,
      ...step.blocks.flatMap((b) => [b.file ?? "", b.code]),
    ])
    .join("\n")

describe("guide", () => {
  it("installs, styles, describes, shows and checks, in that order", () => {
    expect(guide(INITIAL).map((s) => s.id)).toEqual([
      "shadcn",
      "install",
      "styles",
      "fields",
      "view",
      "lint",
      "check",
    ])
    expect(all()).toContain("pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn")
  })

  it.each([
    ["pnpm", "pnpm dlx shadcn@latest", "pnpm run build"],
    ["npm", "npx shadcn@latest", "npm run build"],
    ["yarn", "yarn dlx shadcn@latest", "yarn run build"],
    ["bun", "bunx --bun shadcn@latest", "bun run build"],
  ] as const)("speaks %s", (manager, dlx, build) => {
    const text = all(answers({ manager }))
    expect(text).toContain(`${dlx} add`)
    expect(text).toContain(build)
  })

  it.each([
    [
      "next",
      true,
      "src/app/globals.css",
      '@import "../data-viewercn/react/data-viewercn.css";',
      "src/components/issues.tsx",
    ],
    [
      "next",
      false,
      "app/globals.css",
      '@import "../data-viewercn/react/data-viewercn.css";',
      "components/issues.tsx",
    ],
    [
      "vite",
      true,
      "src/index.css",
      '@import "./data-viewercn/react/data-viewercn.css";',
      "src/components/issues.tsx",
    ],
    [
      "vite",
      false,
      "index.css",
      '@import "./data-viewercn/react/data-viewercn.css";',
      "components/issues.tsx",
    ],
  ] as const)("has the paths of %s (src: %s)", (framework, srcDir, styles, line, view) => {
    const text = all(answers({ framework, srcDir }))
    for (const part of [styles, line, view]) expect(text).toContain(part)
  })

  it("asks to prepare shadcn according to what is there", () => {
    expect(all(answers({ shadcn: "none" }))).toContain("shadcn@latest init -b ui-sdk -p nova")
    expect(all(answers({ shadcn: "other" }))).toContain("Base UI")
    expect(guide(answers({ shadcn: "ui-sdk" })).map((s) => s.id)).not.toContain("shadcn")
  })

  it("has a theme step only for what differs from the project's", () => {
    const red = setValue(INITIAL, "primary", "light", "red")
    expect(guide(red).map((s) => s.id)).toContain("theme")
    const imported = setTheme(
      red,
      ":root { --primary: red; } .dark { --primary: oklch(0.922 0 0); }",
    )
    expect(guide(imported).map((s) => s.id)).not.toContain("theme")
  })

  it("warns that a shadcn theme's chart colors replace the palette", () => {
    expect(all(setTheme(INITIAL, ":root { --chart-1: gray }"))).toContain("--chart-1")
  })

  it("adds what Prisma needs, and its files", () => {
    const state = answers({ prisma: true })
    expect(guide(state).map((s) => s.id)).toEqual([
      "shadcn",
      "prisma",
      "install",
      "styles",
      "fields",
      "view",
      "lint",
      "check",
    ])
    expect(all(state)).toContain("pnpm add @prisma/client@7")
    expect(all(state)).toContain("pnpm approve-builds")
    expect(all(answers({ prisma: true, manager: "npm" }))).not.toContain("approve-builds")
  })

  it("warns partial installs that the menu still offers every layout", () => {
    expect(all(answers({ layouts: ["table"] }))).toContain("menu")
  })

  it("says where the server goes without Next, and how dark is turned on", () => {
    const text = all(answers({ framework: "vite", prisma: true, dark: "media" }))
    expect(text).toContain("Sans Next")
    expect(text).toContain("préférence du système")
    expect(all(answers({ prisma: true, srcDir: false }))).toContain("app/api/issues/route.ts")
  })

  it("says what to check in the language chosen", () => {
    expect(all(setLocale(INITIAL, "fr"))).toContain("fr")
  })
})

describe("the application's fields", () => {
  const own = setData(INITIAL, { fields: { name: { type: "text" } }, sample: [] })

  it("are the ones written, on both sides", () => {
    expect(all(own)).toContain("name: field.text(),")
    expect(all(own)).not.toContain("urgent")
    expect(all({ ...own, project: { ...own.project, prisma: true } })).toContain(
      "name: z.string(),",
    )
  })

  it("are never followed by the sample's rows", () => {
    const secret = setData(INITIAL, {
      fields: { name: { type: "text" } },
      sample: [{ id: 1, name: "Ada Lovelace" }],
    })
    expect(all(secret)).not.toContain("Ada")
  })

  it("warns of a start view on a layout that isn't installed", () => {
    const started = setStart(answers({ layouts: ["table"] }), "layout=board")
    expect(all(started)).toContain("board n'est pas parmi les layouts")
  })
})

describe("guideMarkdown", () => {
  it("writes steps with their text, files and commands", () => {
    const steps = guide(answers({ prisma: true })).filter((s) => s.id === "prisma")
    const text = guideMarkdown(steps)
    expect(text).toMatch(/^## Préparer Prisma\n\nPrisma 7/)
    expect(text).toContain("```bash\npnpm add @prisma/client@7")
    expect(text).toContain("`prisma.config.ts`\n\n```ts\nimport { defineConfig }")
    expect(text.endsWith("})\n```\n")).toBe(true)
  })
})

describe("the look chosen in the sidebar", () => {
  const lyra = choose(INITIAL, "style", "lyra")
  const project = (state: BuilderState, patch: Partial<Project>) => setProject(state, patch)
  const step = (state: BuilderState, id: string) => guide(state).find((s) => s.id === id)
  const written = (state: BuilderState, id: string) =>
    step(state, id)
      ?.blocks.map((b) => b.code)
      .join("\n")

  it("installs shadcn's components of the same style", () => {
    expect(written(lyra, "shadcn")).toContain(`init -b ui-sdk -p ${shadcnCode(lyra.choices)}`)
  })

  it("applies it to a project that already has shadcn, and only then", () => {
    const there = project(lyra, { shadcn: "ui-sdk" })
    expect(written(there, "shadcn")).toContain(`shadcn@latest apply ${shadcnCode(lyra.choices)}`)
    expect(step(project(INITIAL, { shadcn: "ui-sdk" }), "shadcn")).toBeUndefined()
  })

  it("loads the fonts with next/font, and names them in the stylesheet", () => {
    const sera = project(choose(INITIAL, "style", "sera"), { framework: "next" })
    const fonts = written(sera, "fonts")
    expect(fonts).toContain('import { Noto_Sans, Playfair_Display } from "next/font/google"')
    expect(fonts).toContain('variable: "--font-dv-heading"')
    expect(written(sera, "theme")).toContain("--dv-heading-font: var(--font-dv-heading);")
    expect(written(sera, "theme")).toContain("font-family: var(--font-dv-body);")
  })

  it("loads them from Fontsource without next/font", () => {
    const vite = project(lyra, { framework: "vite" })
    expect(written(vite, "fonts")).toContain("pnpm add @fontsource-variable/jetbrains-mono")
    expect(written(vite, "fonts")).toContain('@import "@fontsource-variable/jetbrains-mono";')
    expect(written(vite, "theme")).toContain('"JetBrains Mono Variable", monospace')
  })

  it("gives a font without a variable version its weight", () => {
    const state = choose(INITIAL, "heading", "instrument-serif")
    expect(written(project(state, { framework: "next" }), "fonts")).toContain('weight: "400"')
    expect(written(project(state, { framework: "vite" }), "fonts")).toContain(
      "@fontsource/instrument-serif",
    )
  })

  it("has no font step while the project keeps its own", () => {
    expect(step(INITIAL, "fonts")).toBeUndefined()
    expect(step(setValue(INITIAL, "font", "light", "Comic Sans MS"), "fonts")).toBeUndefined()
  })
})
