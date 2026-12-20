"use client"
import { ChartLine, Copy, Ellipsis, PanelRight, Trash2, Workflow } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { Calendar } from "../../src/model/calendar.ts"
import { type DashboardDef, defaultDashboard } from "../../src/model/dashboard.ts"
import type { Fields, Item } from "../../src/model/fields.ts"
import { createStorageViewStore, type ViewStore } from "../../src/model/store.ts"
import { ItemDetail } from "../../src/react/detail.tsx"
import { Layouts } from "../../src/react/layouts.tsx"
import { Toolbar } from "../../src/react/toolbar.tsx"
import { useViewState } from "../../src/react/use-view-state.ts"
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
  const [dashboard, setDashboard] = useState<DashboardDef>(defaultDashboard)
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
      {/* The app's own tools: placeholders here, to show where they go. */}
      <ViewHeader title="@demo's untitled project">
        <Badge variant="outline">Add status update</Badge>
        <ButtonGroup>
          <Button variant="outline">
            <ChartLine data-icon="inline-start" aria-hidden="true" />
            Insights
          </Button>
          <Button variant="outline">
            <Workflow data-icon="inline-start" aria-hidden="true" />
            Workflows <Badge variant="secondary">7</Badge>
          </Button>
        </ButtonGroup>
        <ButtonGroup>
          <Button variant="outline" size="icon" aria-label="Toggle panel">
            <PanelRight aria-hidden="true" />
          </Button>
          <Button variant="outline" size="icon" aria-label="Project menu">
            <Ellipsis aria-hidden="true" />
          </Button>
        </ButtonGroup>
      </ViewHeader>
      {store ? <ViewTabs store={store} /> : null}
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
