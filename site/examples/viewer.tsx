"use client"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import type { Item } from "../../src/model/fields.ts"
import { ItemDetail } from "../../src/react/detail.tsx"
import { Layouts } from "../../src/react/layouts.tsx"
import { Toolbar } from "../../src/react/toolbar.tsx"
import { useStoredDashboard } from "../../src/react/use-stored-dashboard.ts"
import { useViewState } from "../../src/react/use-view-state.ts"
import { DataViewer } from "../../src/react/viewer.tsx"
import { fields } from "./fields.ts"

export function Issues({ data }: { data: Item[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [value, onValueChange] = useViewState(fields, {
    search,
    navigate: (next, mode) => router[mode](next ? `${pathname}?${next}` : pathname),
  })
  const [items, setItems] = useState(data)

  const [dashboard, setDashboard] = useStoredDashboard()

  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      // Without it nothing can be edited. Return a message to refuse a change.
      onItemChange={(item, patch) =>
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
