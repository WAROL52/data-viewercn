/**
 * The source behind the servers of an application: Hono (4 and 5) and an oRPC router, asked over
 * `Request` and `Response` as a browser would (docs/prisma-adapter-design.md).
 */
import assert from "node:assert/strict"
import { createORPCClient, ORPCError } from "@orpc/client"
import { RPCLink } from "@orpc/client/fetch"
import { os, type RouterClient } from "@orpc/server"
import { RPCHandler } from "@orpc/server/fetch"
import { Hono } from "hono"
import { Hono as Hono5 } from "hono5"
import { afterAll, beforeAll, describe, test } from "vitest"
import { z } from "zod"
import type { ViewResponse } from "../model/engine"
import { db, dialect } from "../test/database"
import { createPrismaSource, type PrismaModel, RequestError } from "./source"

const schema = z.object({ id: z.number(), title: z.string(), urgent: z.boolean() })

/** Who asks: what the host's authentication knows, and the source's scope reads. */
interface Reader {
  urgent: boolean
}
const READERS: Record<string, Reader> = { "Bearer ana": { urgent: false } }

let reads = 0
let onRead = (): void => {}
const counted: PrismaModel = {
  findMany: async (args) => {
    reads++
    const rows = await db.issue.findMany(args)
    onRead()
    return rows
  },
  count: (args) => db.issue.count(args),
}
const source = createPrismaSource<Reader>({
  ...dialect,
  model: counted,
  schema,
  scope: ({ urgent }) => ({ urgent }),
})

beforeAll(async () => {
  await db.issue.deleteMany()
  await db.issue.createMany({
    data: Array.from({ length: 2000 }, (_, i) => ({
      id: i + 1,
      title: `item ${i + 1}`,
      status: "todo" as const,
      urgent: i % 2 === 1,
    })),
  })
})
afterAll(async () => {
  await db.issue.deleteMany()
  await db.$disconnect()
})

/** The route of the documentation. */
function honoApp(App: typeof Hono) {
  const app = new App<{ Variables: { reader: Reader } }>()
  app.use("/issues/*", async (c, next) => {
    const reader = READERS[c.req.header("authorization") ?? ""]
    if (!reader) return c.json({ message: "Sign in first" }, 401)
    c.set("reader", reader)
    await next()
  })
  app.post("/issues/query", async (c) => {
    const body = await c.req.json().catch(() => null)
    return c.json(await source.query(body, c.get("reader"), { signal: c.req.raw.signal }))
  })
  app.onError((error, c) =>
    error instanceof RequestError
      ? c.json({ message: error.message }, 400)
      : c.json({ message: "Something broke" }, 500),
  )
  return app
}

describe.each([
  ["Hono 4", Hono],
  ["Hono 5", Hono5 as unknown as typeof Hono],
])("behind %s", (_, App) => {
  const app = honoApp(App)
  const ask = (body: unknown, headers: Record<string, string> = { authorization: "Bearer ana" }) =>
    app.request("/issues/query", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })

  test("a view is answered with what its reader sees", async () => {
    const answer = await ask({ q: "item", limit: 3, sort: [{ field: "title", dir: "asc" }] })
    assert.equal(answer.status, 200)
    const body = (await answer.json()) as ViewResponse
    assert.equal(body.total, 1000)
    assert.deepEqual(
      body.items.map((i) => i.title),
      ["item 1", "item 1001", "item 1003"],
    )
    const next = (await (
      await ask({ q: "item", limit: 3, sort: [{ field: "title", dir: "asc" }], cursor: body.next })
    ).json()) as ViewResponse
    assert.equal(next.items[0]?.title, "item 1005")
  })

  test.each([
    ["a body that is not JSON", "{not json"],
    ["a body that is not a request", { limit: -1 }],
    ["a cursor of its own making", { cursor: "nope" }],
  ])("%s is a bad request", async (_, body) => {
    const answer = await ask(body)
    assert.equal(answer.status, 400)
    assert.match(((await answer.json()) as { message: string }).message, /^data-viewercn: /)
  })

  test("nobody reads without signing in", async () => {
    reads = 0
    assert.equal((await ask({}, {})).status, 401)
    assert.equal(reads, 0)
  })
})

const base = os.$context<{ authorization?: string; signal?: AbortSignal }>()
const signedIn = base.use(({ context, next }) => {
  const reader = READERS[context.authorization ?? ""]
  if (!reader) throw new ORPCError("UNAUTHORIZED")
  return next({ context: { reader } })
})
const router = {
  issues: {
    // The source checks the request itself: nothing to declare twice.
    query: signedIn.input(z.unknown()).handler(async ({ input, context, signal }) => {
      try {
        return await source.query(input, context.reader, signal ? { signal } : {})
      } catch (error) {
        if (error instanceof RequestError)
          throw new ORPCError("BAD_REQUEST", { message: error.message })
        throw error
      }
    }),
  },
}

function client(authorization?: string): RouterClient<typeof router> {
  const handler = new RPCHandler(router)
  return createORPCClient(
    new RPCLink({
      url: "http://app.test/rpc",
      fetch: async (request, init) => {
        const answer = await handler.handle(new Request(request, init), {
          prefix: "/rpc",
          context: authorization ? { authorization } : {},
        })
        return answer.response ?? new Response("Not found", { status: 404 })
      },
    }),
  )
}

describe("behind an oRPC router", () => {
  test("a view is answered with what its reader sees", async () => {
    const answer = await client("Bearer ana").issues.query({ q: "item", limit: 2 })
    assert.equal(answer.total, 1000)
    assert.deepEqual(
      answer.items.map((i) => i.id),
      [1, 3],
    )
  })

  test("what is not a request is a bad request, and says why", async () => {
    await assert.rejects(client("Bearer ana").issues.query({ limit: -1 }), (error) => {
      assert.ok(error instanceof ORPCError)
      assert.equal(error.code, "BAD_REQUEST")
      assert.match(error.message, /^data-viewercn: /)
      return true
    })
    await assert.rejects(client().issues.query({}), { code: "UNAUTHORIZED" })
  })
})

describe("a request given up", () => {
  // Every row is read, run after run, to make this order.
  const long = { chart: undefined, group: "title" }

  test("reads nothing more once it is", async () => {
    const given = new AbortController()
    reads = 0
    onRead = () => given.abort(new Error("gone"))
    const many = createPrismaSource<Reader>({
      ...dialect,
      model: counted,
      schema,
      scope: () => ({}),
      maxGroups: 5000,
    })
    try {
      await assert.rejects(
        many.query({ ...long, limit: 0 }, { urgent: false }, { signal: given.signal }),
        /gone/,
      )
      assert.equal(reads, 1)
    } finally {
      onRead = () => {}
    }
  })

  test("reads nothing at all when it already is", async () => {
    reads = 0
    await assert.rejects(source.query({}, { urgent: false }, { signal: AbortSignal.abort() }), {
      name: "AbortError",
    })
    assert.equal(reads, 0)
  })
})

test("a signal changes nothing of an answer that is waited for", async () => {
  const whole = createPrismaSource({
    ...dialect,
    model: db.issue,
    schema: schema.extend({ estimate: z.number().nullable() }),
    scope: () => ({}),
    maxGroups: 5000,
  })
  const request = { group: "title", aggregate: { op: "sum", field: "estimate" }, limit: 2 }
  const signal = new AbortController().signal
  assert.deepEqual(
    await whole.query(request, undefined, { signal }),
    await whole.query(request, undefined),
  )
})
