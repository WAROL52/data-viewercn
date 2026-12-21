"use client"

/** The layout the view state asks for. */
import { memo, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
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
    <>
      <Refusal />
      <Sliced>
        {state.layout === "dashboard" ? (
          <DashboardView value={dashboard} onValueChange={onDashboardChange} />
        ) : (
          <ViewBody />
        )}
      </Sliced>
    </>
  )
})

/** Why a change made by a gesture was refused: the server's own words. */
function Refusal(): ReactNode {
  const { refusal, dismissRefusal, t } = useViewer()
  if (!refusal) return null
  return (
    <div data-slot="dv-refusal" role="alert" className="flex items-center gap-3 text-sm">
      <span className="text-destructive">{t("edit.refused", { message: refusal })}</span>
      <Button variant="outline" size="sm" onClick={dismissRefusal}>
        {t("common.close")}
      </Button>
    </div>
  )
}
