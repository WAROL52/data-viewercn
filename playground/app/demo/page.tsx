import { Suspense } from "react"
import type { Calendar } from "../../../src/model/calendar.ts"
import { fields, items } from "../../lib/demo-data.ts"
import { Viewer } from "../viewer.tsx"

/** An example calendar: an application declares its own. */
const CALENDAR: Calendar = [
  { weekday: 0, kind: "disabled", label: "Weekend" },
  { weekday: 6, kind: "disabled", label: "Weekend" },
  { date: "01-01", kind: "holiday", label: "New Year" },
  { date: "05-01", kind: "holiday", label: "Labour Day" },
  { date: "2026-03-12", kind: "disabled", label: "Office closed" },
  { date: "2026-03-18", until: "2026-03-19", kind: "special", label: "Team seminar" },
  { date: "2026-03-25", kind: "special", label: "Release" },
]

export default function Page() {
  return (
    <main>
      <h1>Demo: 240 items</h1>
      <Suspense>
        <Viewer mode="csr" fields={fields} data={items} calendar={CALENDAR} />
      </Suspense>
    </main>
  )
}
