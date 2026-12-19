import { Suspense } from "react"
import { fields, items } from "../../lib/demo-data.ts"
import { Viewer } from "../viewer.tsx"

export default function Page() {
  return (
    <main>
      <h1>Demo: 240 items</h1>
      <Suspense>
        <Viewer mode="csr" fields={fields} data={items} />
      </Suspense>
    </main>
  )
}
