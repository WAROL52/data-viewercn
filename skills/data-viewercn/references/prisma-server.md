# Server-side views with Prisma

The server adapter answers a view's requests (filter, sort, pages, counts over the whole result, chart data) from Prisma. It only **reads**. Tested with Prisma 7 on SQLite and PostgreSQL 18.

## Install

```bash
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-prisma
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-query
pnpm add @prisma/client@7 @prisma/adapter-better-sqlite3 @tanstack/react-query zod
pnpm add -D prisma@7
pnpm approve-builds      # pnpm: allow the build scripts of the native packages
```

Pin Prisma **7** (`pnpm add -D prisma` currently resolves a v8 candidate). Prisma 7 reads the database URL from `prisma.config.ts` at the root:

```ts
import { defineConfig } from "prisma/config"
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" },
})
```

## PostgreSQL

```bash
pnpm add @prisma/client@7 @prisma/adapter-pg @tanstack/react-query zod
```

```ts
// The session MUST be in UTC: @prisma/adapter-pg 7.10.1 shifts every timestamptz otherwise.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, options: "-c TimeZone=UTC" })
createPrismaSource({ model: db.issue, schema, scope, mode: "insensitive" /* required on PostgreSQL */ })
```

- Native enums: declare `z.enum`. The model's own are detected; name those read through a relation in `enums: ["role"]`.
- `@db.Uuid` columns: declare `z.uuid()`, never `z.string()`. They are not part of the free text.
- `Int`/`BigInt` read through a relation: declare `z.int32()`.
- `Json` columns and scalar lists (`String[]`) can't be exposed: use a column or a relation.
- Text is ordered by the database's collation; `C.UTF-8` (or `COLLATE "C"`) gives the browser's order.

## Volume and indexes

Index the scope column first, then each sorted or grouped column, then `id` (`@@index([projectId, title, id])`). Descending sorts on nullable columns need `CREATE INDEX ... (projectId, estimate DESC NULLS LAST, id)` in a migration; free-text search needs a `pg_trgm` GIN index. A column required in the zod schema must be `NOT NULL` in the database. Charts and roadmaps hold one row per result in memory. `maxGroups` (200) bounds groups, board columns and slices.

## The source and the read route

```ts
import { z } from "zod"
import { createPrismaSource, type PrismaModel, RequestError } from "@/data-viewercn/server/source"

// What may leave the server. A field the schema does not name is never read, filtered or sorted on.
export const schema = z.object({
  id: z.number(),
  title: z.string(),
  status: z.enum(["Todo", "Done"]),
  assignee: z.string().nullable(),
  dueAt: z.date().nullable(),          // DateTime → z.date() ; Decimal/BigInt → z.number()
})

export const visibleTo = (userId: string) => ({ project: { members: { some: { id: userId } } } })

export const source = createPrismaSource<{ userId: string }>({
  model: db.issue,                                     // your Prisma delegate
  schema,
  columns: { assignee: "assignee.name" },              // schema key → relation column
  scope: ({ userId }) => visibleTo(userId),            // mandatory: rows this reader may see
  fields: {                                            // what a schema cannot say
    dueAt: { label: "Due" },
    assignee: { editable: false },
    status: { options: [{ value: "Todo", color: "#d97706" }, { value: "Done", color: "#16a34a" }] },
  },
})

// app/api/issues/route.ts
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    return Response.json(await source.query(body, { userId: await userOf(request) }))
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ message: error.message }, { status: 400 })
    throw error
  }
}
```

Guarantees to keep intact: the schema *chooses* fields, it does not rewrite them (a `transform` is rejected; to hide a value expose another column); `scope` is mandatory and is ANDed into every read; a filter holds at most 100 conditions and a grouping at most 200 values.

Prisma type mapping: `DateTime` → `z.date()` (the field is a `YYYY-MM-DD` date) or `z.iso.date()` for a text date; `Decimal`/`BigInt` → `z.number()` (precision beyond 2^53 is lost); `Boolean/String/Int/Float` → the same-named zod type; fixed values → `z.enum()`. `z.string()` on a DateTime column throws an error that says so.

## Behind Hono or oRPC

The source depends on no server: give it the received body, what your authentication knows of the reader, and the request's `signal` (it stops reading once the client gives up; the SQL query already sent still ends). `RequestError` is a 400; the reader never comes from the body.

```ts
// Hono
app.post("/issues/query", async (c) => {
  const body = await c.req.json().catch(() => null)
  return c.json(await source.query(body, { userId: c.get("userId") }, { signal: c.req.raw.signal }))
})
app.onError((error, c) =>
  error instanceof RequestError
    ? c.json({ message: error.message }, 400)
    : c.json({ message: "Something broke" }, 500),
)

// oRPC
const query = signedIn.input(z.unknown()).handler(async ({ input, context, signal }) => {
  try {
    return await source.query(input, { userId: context.userId }, signal ? { signal } : {})
  } catch (error) {
    if (error instanceof RequestError) throw new ORPCError("BAD_REQUEST", { message: error.message })
    throw error
  }
})
```

On the client, `load` calls the procedure instead of `fetch`: `const load = (request, { signal }) => client.issues.query(request, { signal })`. A `Date`-free, plain JSON answer crosses both.

## The write route (yours)

The source never writes. Apply the same visibility as the reads, and return a message to refuse:

```ts
const editable = schema.pick({ title: true, status: true, assignee: true }).partial()

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const patch = editable.safeParse(await request.json().catch(() => null))
  if (!patch.success) return Response.json({ message: "Nothing to change there" }, { status: 400 })
  const { id } = await params
  const done = await db.issue.updateMany({
    where: { id: Number(id), ...visibleTo(await userOf(request)) },   // same scope as reads
    data: patch.data,
  })
  if (!done.count) return Response.json({ message: "No such item" }, { status: 404 })
  return Response.json({})
}
```

## The client

Import paths: `useServerView` from `@/data-viewercn/react/use-server-view` (item `data-viewercn-query`), `ViewRequest`/`ViewResponse` types from `@/data-viewercn/model/engine`, `Fields` from `@/data-viewercn/model/fields`, `QueryClient`/`QueryClientProvider` from `@tanstack/react-query`.

```tsx
"use client"
const load = async (request: ViewRequest, { signal }: { signal: AbortSignal }) => {
  const r = await fetch("/api/issues", { method: "POST", body: JSON.stringify(request), signal })
  if (!r.ok) throw new Error(`The server answered ${r.status}`)
  return (await r.json()) as ViewResponse
}

export function Issues({ fields }: { fields: Fields }) {     // fields = source.fields from a server component
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <Suspense><Viewer fields={fields} /></Suspense>
    </QueryClientProvider>
  )
}

function Viewer({ fields }: { fields: Fields }) {
  /* router + useViewState as in react-integration.md */
  const view = useServerView({ fields, state: value, load /*, limit, locale, queryKey: ["project", id] */ })
  return (
    <DataViewer aria-label="Issues" fields={fields} value={value} onValueChange={onValueChange}
      result={view.result} pages={view.pages}
      onItemChange={async (item, patch) => {
        const r = await fetch(`/api/issues/${item.id}`, { method: "PATCH", body: JSON.stringify(patch) })
        if (!r.ok) return ((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? `Server ${r.status}`
        await view.refresh()            // counts and groups follow
      }}>
      <Toolbar /><Layouts /><ItemDetail />
    </DataViewer>
  )
}
```

- Board columns, charts, dashboard blocks and the roadmap each get their own requests; `useServerView` handles them and pages with "load more". `queryKey` must tell apart data from different projects/teams, or the cache mixes them.
- `locale` passed to `useServerView` makes the server name chart buckets in the viewer's language.
- SQLite limits: a filter with `%`, `_`, an accent or more than 10 conditions makes the adapter read rows each request: avoid on very large tables.

## SSR and the server adapter

`useServerView` fetches from the browser (TanStack Query, previous data kept while loading). A server render therefore contains the layout, filter and sort for the URL but **not the rows**: they arrive after hydration. If you need rows in the first HTML, render the first page with the browser-side `items` path (`rendering-modes.md`) and switch to `useServerView` when the user filters or pages, or accept the short loading state (the layouts show a loading status while a page is on its way). Do not hand-roll a second data path without telling the user.

## Checklist

1. Prisma 7 pinned, `prisma.config.ts`, client generated, DB reachable.
2. `scope` written and tested with two users.
3. Schema types match Prisma types (dates, decimals).
4. Read route returns 400 with `{message}` on `RequestError`.
5. Write route uses the same scope; refuses with a message.
6. Client wraps in `QueryClientProvider` and `Suspense`; `queryKey` includes the tenant.
