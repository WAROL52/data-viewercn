import { schema, visibleTo } from "./server"

declare const db: { issue: { updateMany(args: unknown): Promise<{ count: number }> } }
declare const userOf: (request: Request) => Promise<string>

// What a view may change: the source only reads, so the writes are yours.
const editable = schema.pick({ title: true, status: true, assignee: true }).partial()

// app/api/issues/[id]/route.ts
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
