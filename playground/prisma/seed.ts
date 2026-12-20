/** Fills an empty database with the items of the demo. */
import { items } from "../lib/demo-data.ts"
import { createClient } from "./client.ts"

const db = createClient(process.env.DATABASE_URL ?? "file:./prisma/dev.db")

if ((await db.issue.count()) === 0) {
  for (const item of items) {
    const { id, title, status, priority, estimate, end, assignee, criticality, wave } =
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
