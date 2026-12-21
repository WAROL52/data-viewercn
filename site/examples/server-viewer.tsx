"use client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import type { ViewRequest, ViewResponse } from "../../src/model/engine"
import type { Fields } from "../../src/model/fields"
import { ItemDetail } from "../../src/react/detail"
import { Layouts } from "../../src/react/layouts"
import { Toolbar } from "../../src/react/toolbar"
import { useServerView } from "../../src/react/use-server-view"
import { useStoredDashboard } from "../../src/react/use-stored-dashboard"
import { useViewState } from "../../src/react/use-view-state"
import { DataViewer } from "../../src/react/viewer"

async function load(request: ViewRequest, { signal }: { signal: AbortSignal }) {
  const response = await fetch("/api/issues", {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  })
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  return (await response.json()) as ViewResponse
}

// `fields` comes from the page, a server component: <Issues fields={source.fields} />
export function Issues({ fields }: { fields: Fields }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      {/* Next renders a page that reads the URL under Suspense. */}
      <Suspense>
        <Viewer fields={fields} />
      </Suspense>
    </QueryClientProvider>
  )
}

function Viewer({ fields }: { fields: Fields }) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [value, onValueChange] = useViewState(fields, {
    search,
    navigate: (next, mode) => router[mode](next ? `${pathname}?${next}` : pathname),
  })
  const view = useServerView({ fields, state: value, load })
  const [dashboard, setDashboard] = useStoredDashboard()

  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      value={value}
      onValueChange={onValueChange}
      result={view.result}
      pages={view.pages}
      onItemChange={async (item, patch) => {
        const response = await fetch(`/api/issues/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        })
        // A message refuses the change, and is shown to the user.
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null
          return body?.message ?? `The server answered ${response.status}`
        }
        // Asks the server again, so the counts and the groups follow.
        await view.refresh()
      }}
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
