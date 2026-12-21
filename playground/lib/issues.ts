/**
 * The data of the /prisma page: a Prisma client on the playground's SQLite file, what may leave it,
 * and the source of the view. Server only.
 */
import { z } from "zod"
import { createPrismaSource } from "../../src/server/source.ts"
import { createClient } from "../prisma/client.ts"
import { fields } from "./demo-data.ts"

const shared = globalThis as { db?: ReturnType<typeof createClient> }
// One client, also when Next reloads this module.
shared.db ??= createClient(process.env.DATABASE_URL ?? "file:./prisma/dev.db")
export const db = shared.db

const choice = (name: "status" | "priority") =>
  z.enum((fields[name].options ?? []).map((o) => o.value) as [string, ...string[]])

const schema = z.object({
  id: z.number(),
  title: z.string(),
  assignee: z.string().nullable(),
  status: choice("status"),
  priority: choice("priority").nullable(),
  estimate: z.number().nullable(),
  startAt: z.date().nullable(),
  endAt: z.date().nullable(),
  due: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  labels: z.array(z.string()),
})

export const source = createPrismaSource({
  model: db.issue,
  schema,
  // An app says here which rows its reader may see, from who they are:
  // scope: ({ userId }) => ({ project: { members: { some: { id: userId } } } })
  scope: () => ({}),
  columns: { assignee: "assignee.name", labels: "labels.name" },
  fields: {
    title: fields.title,
    assignee: fields.assignee,
    status: fields.status,
    priority: fields.priority,
    estimate: fields.estimate,
    // The first two dates are the bars of a roadmap, unless the view names others.
    startAt: { label: "Start at" },
    endAt: { label: "End at" },
    due: { label: "Due" },
    createdAt: { label: "Created at" },
    updatedAt: { label: "Updated at" },
    labels: { label: "Labels" },
  },
})

/** What a reader may change, checked like anything a browser sends. */
export const patch = z
  .strictObject({
    title: z.string().min(1),
    status: choice("status"),
    priority: choice("priority").nullable(),
    estimate: z.number().nonnegative().nullable(),
    startAt: z.iso.date().nullable(),
    endAt: z.iso.date().nullable(),
    due: z.iso.date().nullable(),
  })
  .partial()
