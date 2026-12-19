"use client"
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { type DashboardDef, defaultDashboard } from "../../src/core/dashboard.ts"
import type { Fields, Item } from "../../src/core/fields.ts"
import { parseState, serializeState, type ViewState } from "../../src/core/state.ts"
import { createStorageViewStore } from "../../src/core/store.ts"
import { createHistoryAdapter } from "../../src/core/url-adapter.ts"
import { BoardView } from "../../src/react/board.ts"
import { ChartView } from "../../src/react/chart.ts"
import { DataViewer } from "../../src/react/core.ts"
import { DashboardView } from "../../src/react/dashboard.ts"
import { RoadmapView } from "../../src/react/roadmap.ts"
import { TableView } from "../../src/react/table.ts"
import { ViewTabs } from "../../src/react/tabs.ts"

const layouts = {
  table: TableView,
  board: BoardView,
  roadmap: RoadmapView,
  chart: ChartView,
  dashboard: DashboardView,
}
const TODAY = "2026-03-10"

/** `mode="ssr"` is read-only links and GET forms. `csr` and `hybrid` use the History API. */
export function Viewer(props: {
  mode: "ssr" | "csr" | "hybrid"
  fields: Fields
  data: Item[]
  search: string
  basePath: string
}) {
  if (props.mode === "ssr") {
    return (
      <DataViewer
        fields={props.fields}
        data={props.data}
        state={parseState(new URLSearchParams(props.search), props.fields)}
        basePath={props.basePath}
        layouts={layouts}
        today={TODAY}
      />
    )
  }
  return <Interactive {...props} mode={props.mode} />
}

function Interactive(props: {
  mode: "ssr" | "csr" | "hybrid"
  fields: Fields
  data: Item[]
  search: string
  basePath: string
}) {
  const [mounted, setMounted] = useState(props.mode === "hybrid")
  useEffect(() => setMounted(true), [])
  const adapter = useMemo(
    () => (typeof window === "undefined" ? undefined : createHistoryAdapter(window)),
    [],
  )
  const subscribe = useCallback(
    (cb: () => void) => adapter?.subscribe(cb) ?? (() => undefined),
    [adapter],
  )
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => props.search,
  )
  const [items, setItems] = useState(props.data)
  const [dashboard, setDashboard] = useState<DashboardDef>(defaultDashboard)
  const store = useMemo(
    () => (typeof window === "undefined" ? undefined : createStorageViewStore(window.localStorage)),
    [],
  )
  const state = parseState(new URLSearchParams(search), props.fields)
  if (!mounted) return <p>Loading…</p>
  const setState = (next: ViewState, mode?: "push" | "replace") =>
    adapter?.write(serializeState(next), mode)
  return (
    <DataViewer
      fields={props.fields}
      data={items}
      state={state}
      onStateChange={setState}
      basePath={props.basePath}
      layouts={layouts}
      today={TODAY}
      onItemChange={(item, patch) =>
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
      dashboard={dashboard}
      onDashboardChange={setDashboard}
      actions={[
        {
          id: "copy",
          label: "Copy id",
          onSelect: (i) => void navigator.clipboard?.writeText(String(i.id)),
        },
      ]}
    >
      {store ? <ViewTabs store={store} /> : null}
    </DataViewer>
  )
}
