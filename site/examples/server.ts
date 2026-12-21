import { z } from "zod"
import { createPrismaSource, type PrismaModel, RequestError } from "../../src/server/source"

declare const db: { issue: PrismaModel } // your Prisma client
declare const userOf: (request: Request) => Promise<string>

// What may leave the server: a field the schema doesn't name is not read, filtered or sorted on.
// A DateTime column is a z.date(), a Decimal or a BigInt a z.number().
export const schema = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["Todo", "Done"]),
  assignee: z.string().nullable(),
  dueAt: z.date().nullable(),
})

// The rows this reader may see: for the reads below, and for the writes.
export const visibleTo = (userId: string) => ({ project: { members: { some: { id: userId } } } })

export const source = createPrismaSource<{ userId: string }>({
  model: db.issue,
  schema,
  columns: { assignee: "assignee.name" },
  scope: ({ userId }) => visibleTo(userId),
  // What a schema can't say: a label, the colors of the options.
  fields: {
    dueAt: { label: "Due" },
    // The write route takes no change of it: the view doesn't offer to edit it.
    assignee: { editable: false },
    status: {
      options: [
        { value: "Todo", color: "#d97706" },
        { value: "Done", color: "#16a34a" },
      ],
    },
  },
})

// app/api/issues/route.ts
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
