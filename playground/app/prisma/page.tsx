import { Suspense } from "react"
import { source } from "../../lib/issues.ts"
import { ServerViewer } from "./viewer.tsx"

export default function Page() {
  return (
    <main>
      <h1>Prisma and SQLite: filtered, sorted and paged by the server</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <ServerViewer fields={source.fields} />
      </Suspense>
    </main>
  )
}
