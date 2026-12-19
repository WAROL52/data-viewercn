"use client"

/** The layout the view state asks for. */
import type { ReactNode } from "react"
import type { DashboardDef } from "../model/dashboard.ts"
import { BoardView } from "./board.tsx"
import { ChartView } from "./chart.tsx"
import { DashboardView } from "./dashboard.tsx"
import { RoadmapView } from "./roadmap.tsx"
import { TableView } from "./table.tsx"
import { useViewer } from "./viewer.tsx"

export interface LayoutsProps {
  /** The dashboard definition, for the dashboard layout. */
  dashboard: DashboardDef
  onDashboardChange: (dashboard: DashboardDef) => void
}

export function Layouts({ dashboard, onDashboardChange }: LayoutsProps): ReactNode {
  const { state, result, t } = useViewer()
  if (result.items.length === 0 && state.layout !== "dashboard")
    return <p className="dv-empty">{t("common.empty")}</p>
  switch (state.layout) {
    case "board":
      return <BoardView />
    case "roadmap":
      return <RoadmapView />
    case "chart":
      return <ChartView />
    case "dashboard":
      return <DashboardView value={dashboard} onValueChange={onDashboardChange} />
    default:
      return <TableView />
  }
}
