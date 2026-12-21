import { RequestError } from "../../../../src/server/source.ts"
import { source } from "../../../lib/issues.ts"

/** A page of the view: the body is its `ViewRequest`. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json().catch(() => null)
    return Response.json(await source.query(body))
  } catch (error) {
    if (error instanceof RequestError)
      return Response.json({ message: error.message }, { status: 400 })
    throw error
  }
}
