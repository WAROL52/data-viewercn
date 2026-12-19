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
      <h1>Hybrid</h1>
      <Viewer
        mode="hybrid"
        fields={fields}
        data={items}
        search={params.toString()}
        basePath="/hybrid"
      />
    </main>
  )
}
