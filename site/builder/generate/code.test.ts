import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { fields as exampleFields } from "../../examples/fields"
import { DEFAULT_PROJECT } from "../project"
import { INITIAL, setLocale, setMessage, setStart } from "../state"
import { DEFAULT_FIELDS, fieldsFile } from "./fields"
import { serverFiles } from "./server"
import { viewerFile } from "./viewer"

const example = (file: string): string =>
  readFileSync(path.resolve(import.meta.dirname, "../../examples", file), "utf8")
    .replaceAll("../../src/", "@/data-viewercn/")
    .replace('from "./fields"', 'from "@/lib/fields"')

// The examples are what the documentation shows and TypeScript checks: the builder writes the same.
describe("the code of the default answers is the documented examples", () => {
  it("has their fields", () => {
    expect(DEFAULT_FIELDS).toEqual(exampleFields)
    expect(fieldsFile(DEFAULT_FIELDS)).toBe(example("fields.ts"))
  })

  it("has their view, with Next and with Vite", () => {
    expect(viewerFile(DEFAULT_PROJECT, INITIAL)).toBe(example("viewer.tsx"))
    expect(viewerFile({ ...DEFAULT_PROJECT, framework: "vite" }, INITIAL)).toBe(
      example("viewer-vite.tsx"),
    )
  })

  it("has their view over a server", () => {
    expect(viewerFile({ ...DEFAULT_PROJECT, prisma: true }, INITIAL)).toBe(
      example("server-viewer.tsx"),
    )
    const vite = viewerFile({ ...DEFAULT_PROJECT, framework: "vite", prisma: true }, INITIAL)
    expect(vite).toContain("useServerView({ fields, state: value, load })")
    expect(vite).not.toContain("next/navigation")
  })
})

describe("fieldsFile", () => {
  it("writes any field, with what it says about itself and no more", () => {
    const code = fieldsFile({
      "due date": { type: "date" },
      size: { type: "select" },
      kind: { type: "select", options: [{ value: "a" }] },
    })
    expect(code).toContain('  "due date": field.date(),\n')
    expect(code).toContain("  size: field.select(\n    [\n    ],\n  ),\n")
    expect(code).toContain('      { value: "a" },\n')
  })

  it("is what the server's schema and overrides are written from", () => {
    const [source] = serverFiles(
      { ...DEFAULT_PROJECT, prisma: true },
      {
        id: { type: "number" },
        size: { type: "select" },
        kind: { type: "select", label: "Kind", options: [{ value: "a", label: "A" }] },
        tag: { type: "select", options: [{ value: "x" }] },
      },
    )
    expect(source?.code).toContain("size: z.string(),")
    expect(source?.code).toContain('kind: {\n      label: "Kind",\n      options: [')
    // Nothing to say beyond the schema: no line.
    expect(source?.code).not.toMatch(/(size|tag): \{/)
    expect(source?.code.match(/\bid: z\./g)).toHaveLength(1)
  })
})

describe("what the answers change", () => {
  it("passes the locale and the changed texts, and names the dashboard in that language", () => {
    const state = setMessage(setLocale(INITIAL, "fr"), "layout.board", "Colonnes")
    const code = viewerFile(DEFAULT_PROJECT, state)
    expect(code).toContain(
      'const messages: Partial<Messages> = {\n  "layout.board": "Colonnes",\n}',
    )
    expect(code).toContain('locale="fr"')
    expect(code).toContain("messages={messages}")
    expect(code).toContain('const t = createTranslator({ locale: "fr", messages })')
    expect(code).toContain("() =>\n    defaultDashboard(t),")
  })

  it.each([
    ["i18next", 'import i18n from "i18next"', "i18n.exists(key)"],
    ["next-intl", 'import { useTranslations } from "next-intl"', "library.has(key)"],
  ] as const)("goes through %s, falling back on the dictionary", (i18n, imported, call) => {
    const code = viewerFile({ ...DEFAULT_PROJECT, i18n }, setLocale(INITIAL, "fr"))
    expect(code).toContain(imported)
    expect(code).toContain(call)
    expect(code).toContain("t={t}")
  })

  it("renders one view alone without a switch, and several with one", () => {
    const one = viewerFile({ ...DEFAULT_PROJECT, layouts: ["board"] }, INITIAL)
    expect(one).toContain("<BoardView />")
    expect(one).not.toContain("Layouts")
    expect(one).not.toContain("function Body")
    const two = viewerFile({ ...DEFAULT_PROJECT, layouts: ["board", "chart"] }, INITIAL)
    expect(two).toContain(
      'if (state.layout === "chart") return <ChartView />\n  return <BoardView />',
    )
  })

  it("adds the header, the saved views and the slice panel when asked", () => {
    const code = viewerFile({ ...DEFAULT_PROJECT, actions: true, savedViews: true }, INITIAL)
    expect(code).toContain("<DashboardMenu value={dashboard} onValueChange={setDashboard} />")
    expect(code).toContain("{store ? <ViewTabs store={store} /> : null}")
    const sliced = viewerFile(
      { ...DEFAULT_PROJECT, layouts: ["table"], slice: true, actions: true },
      INITIAL,
    )
    expect(sliced).toContain("<SlicePanel />")
    expect(sliced).not.toContain("DashboardMenu")
  })
})

describe("a view to start on", () => {
  const started = setStart(INITIAL, "layout=board&columns=status")

  it("is applied to a visit that asks for none, with Next", () => {
    const code = viewerFile(DEFAULT_PROJECT, started)
    expect(code).toContain('const START = "layout=board&columns=status"')
    expect(code).toContain("const [arrived] = useState(search)")
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the text of the generated code
    expect(code).toContain("if (!arrived) router.replace(`${pathname}?${START}`)")
    expect(viewerFile({ ...DEFAULT_PROJECT, prisma: true }, started)).toContain("if (!arrived)")
  })

  it("is written to the address before the first render, with Vite", () => {
    const code = viewerFile({ ...DEFAULT_PROJECT, framework: "vite" }, started)
    expect(code).toContain(
      'if (!adapter.read().toString()) adapter.write(new URLSearchParams(START), "replace")',
    )
  })

  it("is nothing when it is the package's own", () => {
    expect(viewerFile(DEFAULT_PROJECT, setStart(INITIAL, "layout=table"))).not.toContain("START")
  })
})

describe("serverFiles", () => {
  it("writes the source, the two routes and the page from the fields", () => {
    const files = serverFiles({ ...DEFAULT_PROJECT, prisma: true }, DEFAULT_FIELDS)
    expect(files.map((f) => f.path)).toEqual([
      "src/lib/source.ts",
      "src/app/api/issues/route.ts",
      "src/app/api/issues/[id]/route.ts",
      "src/app/issues/page.tsx",
    ])
    expect(files[0]?.code).toContain('status: z.enum(["Todo", "Done"]),')
    expect(files[0]?.code).toContain("due: z.date().nullable(),")
    expect(files[2]?.code).not.toContain("urgent")
  })

  it("leaves out the Next files for another framework", () => {
    const files = serverFiles(
      { ...DEFAULT_PROJECT, framework: "vite", srcDir: false, prisma: true },
      DEFAULT_FIELDS,
    )
    expect(files.map((f) => f.path)).toEqual(["server/source.ts", "server/routes.ts"])
  })
})
