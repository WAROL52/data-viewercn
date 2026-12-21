"use client"
import type { ViewRequest, ViewResponse } from "../../src/model/engine"
import type { Fields } from "../../src/model/fields"
import type { ViewState } from "../../src/model/state"
import { Layouts } from "../../src/react/layouts"
import { Toolbar } from "../../src/react/toolbar"
import { useServerView } from "../../src/react/use-server-view"
import { useStoredDashboard } from "../../src/react/use-stored-dashboard"
import { DataViewer, type DataViewerProps } from "../../src/react/viewer"

async function load(request: ViewRequest, { signal }: { signal: AbortSignal }) {
  const response = await fetch("/api/issues", {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  })
  if (!response.ok) throw new Error(`The server answered ${response.status}`)
  return (await response.json()) as ViewResponse
}

// Rendered under a TanStack Query `QueryClientProvider`.
export function Issues({
  fields,
  value,
  onValueChange,
}: {
  fields: Fields
  value: ViewState
  onValueChange: DataViewerProps["onValueChange"]
}) {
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
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
    </DataViewer>
  )
}
