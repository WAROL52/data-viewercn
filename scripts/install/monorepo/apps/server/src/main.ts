import { createPrismaSource, RequestError } from "@acme/data-views/server"
import { serve } from "@hono/node-server"
import { PrismaPg } from "@prisma/adapter-pg"
import { Hono } from "hono"
import { z } from "zod"
import { PrismaClient } from "../generated/client"

const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    options: "-c TimeZone=UTC",
  }),
})

const schema = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["todo", "doing", "done"]),
  estimate: z.number(),
})

const source = createPrismaSource<string>({
  model: db.issue,
  schema,
  scope: (tenant) => ({ tenant }),
  mode: "insensitive",
})

if (!(await db.issue.count())) {
  const rows = (tenant: string, name: string, length: number) =>
    Array.from({ length }, (_, i) => ({
      tenant,
      title: `${name} task ${String(i + 1).padStart(2, "0")}`,
      status: i % 3 === 2 ? ("done" as const) : ("todo" as const),
      estimate: (i % 5) + 1,
    }))
  await db.issue.createMany({ data: [...rows("acme", "Acme", 60), ...rows("globex", "Globex", 5)] })
}

const app = new Hono<{ Variables: { tenant: string } }>()

// Authentication is the application's: here the tenant is the token.
app.use("*", async (c, next) => {
  const tenant = c.req.header("authorization")?.replace("Bearer ", "")
  if (tenant !== "acme" && tenant !== "globex") return c.json({ message: "Sign in first" }, 401)
  c.set("tenant", tenant)
  await next()
})

app.get("/issues/fields", (c) => c.json(source.fields))

app.post("/issues/query", async (c) => {
  const body = await c.req.json().catch(() => null)
  return c.json(await source.query(body, c.get("tenant"), { signal: c.req.raw.signal }))
})

const change = schema.pick({ title: true, status: true, estimate: true }).partial()

app.patch("/issues/:id", async (c) => {
  const patch = change.safeParse(await c.req.json().catch(() => null))
  if (!patch.success) return c.json({ message: "Nothing to change there" }, 400)
  const where = { id: Number(c.req.param("id")), tenant: c.get("tenant") }
  const item = await db.issue.findFirst({ where })
  if (!item) return c.json({ message: "No such item" }, 404)
  if (item.status === "done") return c.json({ message: "A closed item stays as it is" }, 409)
  await db.issue.updateMany({ where, data: patch.data })
  return c.json({})
})

app.onError((error, c) => {
  if (error instanceof RequestError) return c.json({ message: error.message }, 400)
  console.error(error)
  return c.json({ message: "Something broke" }, 500)
})

serve({ fetch: app.fetch, port: Number(process.env.PORT), hostname: "127.0.0.1" }, () =>
  console.log("ready"),
)
