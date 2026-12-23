import { Hono } from "hono"
import { RequestError } from "../../src/server/source"
import { source } from "./server"

// Your authentication: who asks, and nothing of it comes from the body.
declare const userOf: (request: Request) => Promise<string | null>

export const issues = new Hono<{ Variables: { userId: string } }>()

issues.use("*", async (c, next) => {
  const userId = await userOf(c.req.raw)
  if (!userId) return c.json({ message: "Sign in first" }, 401)
  c.set("userId", userId)
  await next()
})

issues.post("/query", async (c) => {
  const body = await c.req.json().catch(() => null)
  // The signal stops the reading when the browser gives the request up.
  return c.json(await source.query(body, { userId: c.get("userId") }, { signal: c.req.raw.signal }))
})

issues.onError((error, c) => {
  if (error instanceof RequestError) return c.json({ message: error.message }, 400)
  // What the application logs; the reader is told nothing of the database.
  console.error(error)
  return c.json({ message: "Something broke" }, 500)
})
