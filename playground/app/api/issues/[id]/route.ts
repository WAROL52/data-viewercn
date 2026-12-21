import { db, patch } from "../../../../lib/issues.ts"

/** An edit made in the view. The adapter only reads: writing is the app's own. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const id = Number((await params).id)
  const parsed = patch.safeParse(await request.json().catch(() => null))
  if (!Number.isInteger(id) || !parsed.success)
    return Response.json({ message: "This change is not allowed." }, { status: 400 })
  const { startAt, endAt, due, ...data } = parsed.data
  const day = (value: string | null) => (value ? new Date(value) : null)
  // `updateMany` takes a filter: an app adds its scope here, as for reading.
  const { count } = await db.issue.updateMany({
    where: { id },
    data: {
      ...data,
      ...(startAt === undefined ? {} : { startAt: day(startAt) }),
      ...(endAt === undefined ? {} : { endAt: day(endAt) }),
      ...(due === undefined ? {} : { due: day(due) }),
    },
  })
  if (count === 0) return Response.json({ message: "No such item." }, { status: 404 })
  return new Response(null, { status: 204 })
}
