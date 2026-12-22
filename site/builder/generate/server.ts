/** The files of a view over Prisma, written from the fields. */
import type { FieldDef, Fields } from "../../../src/model/fields"
import type { Project } from "../project"
import { inline, literalKey } from "./fields"

export interface SourceFile {
  path: string
  code: string
}

const enumOf = (def: FieldDef): string =>
  def.options?.length
    ? `z.enum([${def.options.map((o) => JSON.stringify(o.value)).join(", ")}])`
    : "z.string()"

/** What a column reads as. A date column is a DateTime of the database. */
const read = (def: FieldDef): string =>
  ({
    text: "z.string()",
    number: "z.number().nullable()",
    date: "z.date().nullable()",
    boolean: "z.boolean()",
    select: enumOf(def),
  })[def.type]

/** What a write may send: a day is text on the way in. */
const written = (def: FieldDef): string =>
  def.type === "date" ? "z.coerce.date().nullable()" : read(def)

/** What a schema can't say: labels, colors, what isn't edited. */
function overrideOf({ type: _, ...said }: FieldDef): string {
  const { options, ...rest } = said
  if (!options?.some((o) => o.color || o.label)) return inline(rest)
  const values = options.map((o) => `        ${inline(o)},\n`).join("")
  const others = Object.entries(rest)
    .map(([key, value]) => `      ${key}: ${JSON.stringify(value)},\n`)
    .join("")
  return `{\n${others}      options: [\n${values}      ],\n    }`
}

const sourceFile = (fields: Fields): string => {
  const entries = Object.entries(fields).filter(([key]) => key !== "id")
  return `import { z } from "zod"
import { createPrismaSource, type PrismaModel } from "@/data-viewercn/server/source"

// Replace by your Prisma client, and \`issue\` by your model.
declare const db: { issue: PrismaModel }

// What may leave the server: a field the schema doesn't name is not read, filtered or sorted on.
export const schema = z.object({
  id: z.number(),
${entries.map(([key, def]) => `  ${literalKey(key)}: ${read(def)},\n`).join("")}})

// The rows this reader may see: for the reads below, and for the writes. Write your own rule.
export const visibleTo = (userId: string) => ({ ownerId: userId })

export const source = createPrismaSource<{ userId: string }>({
  model: db.issue,
  schema,
  scope: ({ userId }) => visibleTo(userId),
  // What a schema can't say: a label, the colors of the options.
  fields: {
${entries
  .map(([key, def]) => {
    const said = overrideOf(def)
    return said === "{  }" ? "" : `    ${literalKey(key)}: ${said},\n`
  })
  .join("")}  },
})
`
}

const readRoute = (
  from: string,
): string => `import { RequestError } from "@/data-viewercn/server/source"
import { source } from "${from}"

// Who is asking: your own session.
declare const userOf: (request: Request) => Promise<string>

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json().catch(() => null)
    return Response.json(await source.query(body, { userId: await userOf(request) }))
  } catch (error) {
    if (error instanceof RequestError)
      return Response.json({ message: error.message }, { status: 400 })
    throw error
  }
}
`

const writeRoute = (from: string, fields: Fields): string => `import { z } from "zod"
import { visibleTo } from "${from}"

declare const db: { issue: { updateMany(args: unknown): Promise<{ count: number }> } }
declare const userOf: (request: Request) => Promise<string>

// What a view may change: the source only reads, so the writes are yours.
const editable = z
  .object({
${Object.entries(fields)
  .filter(([key, def]) => key !== "id" && def.editable !== false)
  .map(([key, def]) => `    ${literalKey(key)}: ${written(def)},\n`)
  .join("")}  })
  .partial()

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const patch = editable.safeParse(await request.json().catch(() => null))
  // The message is what the view shows next to the field: "Not saved: …".
  if (!patch.success) return Response.json({ message: "Nothing to change there" }, { status: 400 })
  const { id } = await params
  const done = await db.issue.updateMany({
    // The same rows as the reads: no one changes what they can't see.
    where: { id: Number(id), ...visibleTo(await userOf(request)) },
    data: patch.data,
  })
  if (!done.count) return Response.json({ message: "No such item" }, { status: 404 })
  return Response.json({})
}
`

const PAGE = `import { Issues } from "@/components/issues"
import { source } from "@/lib/source"

export default function Page() {
  return <Issues fields={source.fields} />
}
`

export function serverFiles(project: Project, fields: Fields): SourceFile[] {
  if (project.framework !== "next")
    // No server of its own: the source and two handlers of web requests, to put behind yours.
    return [
      { path: "server/source.ts", code: sourceFile(fields) },
      {
        path: "server/routes.ts",
        code: routes(fields),
      },
    ]
  const base = project.srcDir ? "src/" : ""
  return [
    { path: `${base}lib/source.ts`, code: sourceFile(fields) },
    { path: `${base}app/api/issues/route.ts`, code: readRoute("@/lib/source") },
    { path: `${base}app/api/issues/[id]/route.ts`, code: writeRoute("@/lib/source", fields) },
    { path: `${base}app/issues/page.tsx`, code: PAGE },
  ]
}

/** Both handlers in one file, for a server that isn't Next's. */
function routes(fields: Fields): string {
  const write = writeRoute("./source", fields)
    .replace('import { z } from "zod"\nimport { visibleTo } from "./source"\n\n', "")
    .replace("declare const userOf: (request: Request) => Promise<string>\n", "")
    .replace("{ params }: { params: Promise<{ id: string }> }", "id: string")
    .replace("  const { id } = await params\n", "")
  const reads = readRoute("./source").replace(
    'import { source } from "./source"',
    'import { z } from "zod"\nimport { source, visibleTo } from "./source"',
  )
  return `${reads}\n${write}`
}
