"use client"

/** A view of the items: the layout the state asks for, beside its slices. */
import type { ReactNode } from "react"
import { BoardView } from "./board.tsx"
import { ChartView } from "./chart.tsx"
import { PageStatus } from "./page-status.tsx"
import { RoadmapView } from "./roadmap.tsx"
import { SlicePanel } from "./slice-panel.tsx"
import { TableView } from "./table.tsx"
import { useViewer } from "./viewer.tsx"

export function Sliced({ children }: { children: ReactNode }): ReactNode {
  const { state } = useViewer()
  if (!state.slice) return children
  return (
    <div
      data-slot="dv-sliced"
      className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start"
    >
      <SlicePanel />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function ViewBody(): ReactNode {
  const { result, pages, t } = useViewer()
  // Closed groups, or groups whose items are still to come, are something to show.
  const nothing = result.total === 0
  if (!pages) return nothing ? <p className="dv-empty">{t("common.empty")}</p> : <Body />
  return (
    <>
      {nothing && !pages.loading && !pages.error ? (
        <p className="dv-empty">{t("common.empty")}</p>
      ) : null}
      {nothing ? null : <Body />}
      <PageStatus />
    </>
  )
}

function Body(): ReactNode {
  const { state } = useViewer()
  switch (state.layout) {
    case "board":
      return <BoardView />
    case "roadmap":
      return <RoadmapView />
    case "chart":
      return <ChartView />
    default:
      return <TableView />
  }
}
