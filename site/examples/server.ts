import { z } from "zod"
import { createPrismaSource, type PrismaModel, RequestError } from "../../src/server/source.ts"

declare const db: { issue: PrismaModel } // your Prisma client
declare const userOf: (request: Request) => Promise<string>

// What may leave the server: a field the schema doesn't name is not read, filtered or sorted on.
const schema = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["Todo", "Done"]),
  assignee: z.string().nullable(),
})

const source = createPrismaSource<{ userId: string }>({
  model: db.issue,
  schema,
  columns: { assignee: "assignee.name" },
  // The rows this reader may see.
  scope: ({ userId }) => ({ project: { members: { some: { id: userId } } } }),
})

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
