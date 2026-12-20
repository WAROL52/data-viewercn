"use client"

/** A view of the items: the layout the state asks for, beside its slices. */
import type { ReactNode } from "react"
import { BoardView } from "./board.tsx"
import { ChartView } from "./chart.tsx"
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
  const { state, result, t } = useViewer()
  if (result.items.length === 0) return <p className="dv-empty">{t("common.empty")}</p>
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
