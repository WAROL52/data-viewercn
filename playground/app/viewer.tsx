"use client"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { type DashboardDef, defaultDashboard } from "../../src/model/dashboard.ts"
import type { Fields, Item } from "../../src/model/fields.ts"
import { createStorageViewStore } from "../../src/model/store.ts"
import { ItemDetail } from "../../src/react/detail.tsx"
import { Layouts } from "../../src/react/layouts.tsx"
import { Toolbar } from "../../src/react/toolbar.tsx"
import { useViewState } from "../../src/react/use-view-state.ts"
import { ViewTabs } from "../../src/react/view-tabs.tsx"
import { DataViewer } from "../../src/react/viewer.tsx"

const TODAY = "2026-03-10"

/**
 * `ssr`: the server renders the page for the URL it got, then the page takes over.
 * `csr`: nothing renders on the server. `hybrid`: like `ssr`, with edits kept in memory.
 */
export function Viewer(props: { mode: "ssr" | "csr" | "hybrid"; fields: Fields; data: Item[] }) {
  const [mounted, setMounted] = useState(props.mode !== "csr")
  useEffect(() => setMounted(true), [])
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [value, onValueChange] = useViewState(props.fields, {
    search,
    navigate: (next, mode) => router[mode](next ? `${pathname}?${next}` : pathname),
  })
  const [items, setItems] = useState(props.data)
  const [dashboard, setDashboard] = useState<DashboardDef>(defaultDashboard)
  const store = useMemo(
    () => (typeof window === "undefined" ? undefined : createStorageViewStore(window.localStorage)),
    [],
  )
  if (!mounted) return <p>Loading…</p>
  return (
    <DataViewer
      aria-label="Issues"
      fields={props.fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      today={TODAY}
      onItemChange={
        props.mode === "ssr"
          ? undefined
          : (item, patch) =>
              setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
    >
      {store ? <ViewTabs store={store} /> : null}
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
