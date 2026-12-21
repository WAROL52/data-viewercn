/** Fills an empty database with the items of the demo. */
import { items } from "../lib/demo-data.ts"
import { createClient } from "./client.ts"

// When an item was written and last touched: around its plan, the same at every seed.
const DAY = 86_400_000
function history(id: number, start: string | null, end: string | null) {
  const planned = start ? Date.parse(start) : Date.UTC(2026, 0, 5 + ((id * 7) % 170))
  const createdAt = new Date(planned - (3 + ((id * 11) % 28)) * DAY)
  const touched = end ? Date.parse(end) : createdAt.getTime()
  return { createdAt, updatedAt: new Date(touched + ((id * 5) % 15) * DAY) }
}

const db = createClient(process.env.DATABASE_URL ?? "file:./prisma/dev.db")

if ((await db.issue.count()) === 0) {
  for (const item of items) {
    const { id, title, status, priority, estimate, start, end, assignee, criticality, wave } =
      item as Record<string, never>
    const labels = [criticality, (wave as string | null)?.slice(0, 2)].filter(Boolean)
    await db.issue.create({
      data: {
        id,
        title,
        status,
        priority,
        estimate,
        due: end ? new Date(end) : null,
        startAt: start ? new Date(start) : null,
        endAt: end ? new Date(end) : null,
        ...history(id, start, end),
        ...(assignee
          ? {
              assignee: {
                connectOrCreate: { where: { name: assignee }, create: { name: assignee } },
              },
            }
          : {}),
        labels: {
          connectOrCreate: labels.map((name) => ({
            where: { name: name as string },
            create: { name: name as string },
          })),
        },
      },
    })
  }
}
await db.$disconnect()
