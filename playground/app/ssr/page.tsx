import { fields, items } from "../../lib/data.ts"
import { Viewer } from "../viewer.tsx"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams))
    for (const x of [v ?? []].flat()) params.append(k, x)
  return (
    <main>
      <h1>ssr</h1>
      <Viewer mode="ssr" fields={fields} data={items} search={params.toString()} />
    </main>
  )
}
