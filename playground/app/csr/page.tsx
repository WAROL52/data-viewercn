import { Suspense } from "react"
import { fields, items } from "../../lib/data.ts"
import { Viewer } from "../viewer.tsx"

export default function Page() {
  return (
    <main>
      <h1>CSR</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Viewer mode="csr" fields={fields} data={items} />
      </Suspense>
    </main>
  )
}
