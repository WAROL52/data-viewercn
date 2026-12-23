import { Suspense } from "react"
import type { Item } from "../../../src/model/fields.ts"
import { fields } from "../../lib/data.ts"
import { Viewer } from "../viewer.tsx"

export const dynamic = "force-dynamic"

/** What an application didn't choose: the browser checks lay it out (pnpm run test:browser). */
const unbroken = "unbroken".repeat(60)
const items: Item[] = [
  { id: 1 },
  {
    id: 2,
    title: unbroken,
    status: "Todo",
    priority: "P0",
    assignee: unbroken,
    estimate: 1e15,
    start: "2026-02-02",
    end: "2026-02-13",
  },
  {
    id: 3,
    title: "👩‍👩‍👧‍👦 🇲🇬 e\u0301 ".repeat(20),
    status: "In progress",
    assignee: "👩‍👩‍👧‍👦",
    start: "2026-02-09",
    end: "2026-03-06",
  },
  {
    id: 4,
    title: "مرحبا بالعالم، هذه جملة طويلة جدا ".repeat(6),
    status: "Done",
    priority: "P2",
    assignee: "שלום",
    start: "2026-03-01",
    end: "2026-03-20",
  },
]

export default function Page() {
  return (
    <main>
      <h1>edge cases</h1>
      <Suspense>
        <Viewer mode="hybrid" fields={fields} data={items} />
      </Suspense>
    </main>
  )
}
