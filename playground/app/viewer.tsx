"use client"
import { Copy, Trash2 } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { Calendar } from "../../src/model/calendar.ts"
import type { Fields, Item } from "../../src/model/fields.ts"
import { createStorageViewStore, type ViewStore } from "../../src/model/store.ts"
import { ItemDetail } from "../../src/react/detail.tsx"
import { Layouts } from "../../src/react/layouts.tsx"
import { Toolbar } from "../../src/react/toolbar.tsx"
import { useStoredDashboard } from "../../src/react/use-stored-dashboard.ts"
import { useViewState } from "../../src/react/use-view-state.ts"
import { CopyLink, DashboardMenu, ExportMenu, FullScreen } from "../../src/react/view-actions.tsx"
import { ViewHeader } from "../../src/react/view-header.tsx"
import { ViewTabs } from "../../src/react/view-tabs.tsx"
import { DataViewer } from "../../src/react/viewer.tsx"

const TODAY = "2026-03-10"

/**
 * `ssr`: the server renders the page for the URL it got, then the page takes over.
 * `csr`: nothing renders on the server. `hybrid`: like `ssr`, with edits kept in memory.
 */
export function Viewer(props: {
  mode: "ssr" | "csr" | "hybrid"
  fields: Fields
  data: Item[]
  /** Days to mark, which the page then lets the reader edit. */
  calendar?: Calendar
}) {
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
  const [calendar, setCalendar] = useState(props.calendar)
  const [dashboard, setDashboard] = useStoredDashboard()
  const [store, setStore] = useState<ViewStore>()
  useEffect(() => setStore(createStorageViewStore(window.localStorage)), [])
  if (!mounted) return <p>Loading…</p>
  return (
    <DataViewer
      aria-label="Issues"
      fields={props.fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      today={TODAY}
      {...(calendar ? { calendar, onCalendarChange: setCalendar } : {})}
      // The actions are the app's own: these two show where they go.
      itemActions={(item) => (
        <>
          <DropdownMenuItem onSelect={() => void navigator.clipboard.writeText(String(item.title))}>
            <Copy aria-hidden="true" />
            Copy title
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setItems((all) => all.filter((i) => i.id !== item.id))}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </>
      )}
      onItemChange={
        props.mode === "ssr"
          ? undefined
          : (item, patch) =>
              setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
    >
      {/* The app places the tools it wants here, its own among them. */}
      <ViewHeader title="@demo's untitled project">
        <CopyLink />
        <ExportMenu name="issues" />
        <FullScreen />
        <DashboardMenu value={dashboard} onValueChange={setDashboard} />
      </ViewHeader>
      {store ? <ViewTabs store={store} /> : null}
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
