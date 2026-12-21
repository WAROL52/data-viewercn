"use client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import type { ViewRequest, ViewResponse } from "../../../src/model/engine.ts"
import type { Fields, Item } from "../../../src/model/fields.ts"
import { ItemDetail } from "../../../src/react/detail.tsx"
import { Layouts } from "../../../src/react/layouts.tsx"
import { Toolbar } from "../../../src/react/toolbar.tsx"
import { useServerView } from "../../../src/react/use-server-view.ts"
import { useStoredDashboard } from "../../../src/react/use-stored-dashboard.ts"
import { useViewState } from "../../../src/react/use-view-state.ts"
import { DataViewer } from "../../../src/react/viewer.tsx"

async function load(request: ViewRequest, { signal }: { signal: AbortSignal }) {
  const response = await fetch("/api/issues", {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  })
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  return (await response.json()) as ViewResponse
}

function View({ fields }: { fields: Fields }) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [state, setState] = useViewState(fields, {
    search,
    navigate: (next, mode) => router[mode](next ? `${pathname}?${next}` : pathname),
  })
  const view = useServerView({ fields, state, load })
  const [dashboard, setDashboard] = useStoredDashboard()

  async function save(item: Item, patch: Record<string, unknown>) {
    const response = await fetch(`/api/issues/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    })
    if (!response.ok) return ((await response.json()) as { message: string }).message
    await view.refresh()
    return undefined
  }

  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      value={state}
      onValueChange={setState}
      result={view.result}
      pages={view.pages}
      onItemChange={save}
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}

export function ServerViewer({ fields }: { fields: Fields }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <View fields={fields} />
      {/* Shows the requests and what the server answered. Left out of production builds. */}
      <ReactQueryDevtools />
    </QueryClientProvider>
  )
}
