import { Suspense } from "react"
import { fields, items } from "../../lib/data.ts"
import { Viewer } from "../viewer.tsx"

export const dynamic = "force-dynamic"

export default function Page() {
  return (
    <main>
      <h1>hybrid</h1>
      <Suspense>
        <Viewer mode="hybrid" fields={fields} data={items} />
      </Suspense>
    </main>
  )
}
