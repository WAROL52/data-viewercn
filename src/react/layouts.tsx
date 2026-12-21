"use client"

/** The layout the view state asks for. */
import { memo, type ReactNode } from "react"
import type { DashboardDef } from "../model/dashboard"
import { DashboardView } from "./dashboard"
import { Sliced, ViewBody } from "./view-body"
import { useViewer } from "./viewer"

export interface LayoutsProps {
  /** The dashboard definition, for the dashboard layout. */
  dashboard: DashboardDef
  onDashboardChange: (dashboard: DashboardDef) => void
}

export const Layouts = memo(function Layouts({
  dashboard,
  onDashboardChange,
}: LayoutsProps): ReactNode {
  const { state } = useViewer()
  return (
    <Sliced>
      {state.layout === "dashboard" ? (
        <DashboardView value={dashboard} onValueChange={onDashboardChange} />
      ) : (
        <ViewBody />
      )}
    </Sliced>
  )
})
