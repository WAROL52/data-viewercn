"use client"

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import type { ViewRequest, ViewResponse } from "./data-viewercn/model/engine"
import type { Fields } from "./data-viewercn/model/fields"
import { ItemDetail } from "./data-viewercn/react/detail"
import { Layouts } from "./data-viewercn/react/layouts"
import { Toolbar } from "./data-viewercn/react/toolbar"
import { useServerView } from "./data-viewercn/react/use-server-view"
import { useStoredDashboard } from "./data-viewercn/react/use-stored-dashboard"
import { useViewState } from "./data-viewercn/react/use-view-state"
import { DataViewer } from "./data-viewercn/react/viewer"

/** The package knows no router: the application gives the query string and how to change it. */
export interface IssuesProps {
  tenant: string
  search: string
  navigate: (next: string, mode: "push" | "replace") => void
}

async function ask<Answer>(tenant: string, path: string, init: RequestInit = {}): Promise<Answer> {
  const response = await fetch(`/api/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${tenant}`, "content-type": "application/json" },
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.message ?? `The server answered ${response.status}`)
  return body as Answer
}

function Viewer({ tenant, search, navigate }: IssuesProps) {
  const fields = useQuery({
    queryKey: ["fields", tenant],
    queryFn: () => ask<Fields>(tenant, "issues/fields"),
  })
  return fields.data ? (
    <View fields={fields.data} tenant={tenant} search={search} navigate={navigate} />
  ) : null
}

function View({ fields, tenant, search, navigate }: IssuesProps & { fields: Fields }) {
  const [value, onValueChange] = useViewState(fields, { search, navigate })
  const view = useServerView({
    fields,
    state: value,
    limit: 20,
    queryKey: [tenant],
    load: (request: ViewRequest, { signal }) =>
      ask<ViewResponse>(tenant, "issues/query", {
        method: "POST",
        body: JSON.stringify(request),
        signal,
      }),
  })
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
        try {
          await ask(tenant, `issues/${item.id}`, { method: "PATCH", body: JSON.stringify(patch) })
        } catch (error) {
          return (error as Error).message
        }
        await view.refresh()
      }}
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}

export function Issues(props: IssuesProps) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <Viewer {...props} />
    </QueryClientProvider>
  )
}
