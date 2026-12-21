import { Suspense } from "react"
import { fields, items } from "../../lib/data.ts"
import { Viewer } from "../viewer.tsx"

export const dynamic = "force-dynamic"

export default function Page() {
  return (
    <main>
      <h1>ssr</h1>
      <Suspense>
        <Viewer mode="ssr" fields={fields} data={items} />
      </Suspense>
    </main>
  )
}
