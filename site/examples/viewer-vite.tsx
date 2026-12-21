import { useState } from "react"
import type { Item } from "../../src/model/fields"
import { createHistoryAdapter } from "../../src/model/url-adapter"
import { ItemDetail } from "../../src/react/detail"
import { Layouts } from "../../src/react/layouts"
import { Toolbar } from "../../src/react/toolbar"
import { useStoredDashboard } from "../../src/react/use-stored-dashboard"
import { useAdapterLocation, useViewState } from "../../src/react/use-view-state"
import { DataViewer } from "../../src/react/viewer"
import { fields } from "./fields"

// Without a router, the state of the view is in the URL through the History API.
const adapter = createHistoryAdapter(window)

const KEY = "issues"
const stored = (fallback: Item[]): Item[] =>
  JSON.parse(localStorage.getItem(KEY) ?? "null") ?? fallback

export function Issues({ data }: { data: Item[] }) {
  const [value, onValueChange] = useViewState(fields, useAdapterLocation(adapter))
  // Keeping the items is up to the app: here, in the browser.
  const [items, setItems] = useState(() => stored(data))
  const [dashboard, setDashboard] = useStoredDashboard()

  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      onItemChange={(item, patch) => {
        const next = items.map((i) => (i.id === item.id ? { ...i, ...patch } : i))
        localStorage.setItem(KEY, JSON.stringify(next))
        setItems(next)
      }}
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
