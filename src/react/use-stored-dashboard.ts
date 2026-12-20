"use client"

/** A dashboard kept in the browser's storage: its sections, its blocks and how each one shows. */
import { useCallback, useEffect, useState } from "react"
import { type DashboardDef, defaultDashboard, parseDashboard } from "../model/dashboard.ts"

export function useStoredDashboard(
  key = "data-viewercn:dashboard",
  initial: () => DashboardDef = defaultDashboard,
): [DashboardDef, (next: DashboardDef) => void] {
  const [value, setValue] = useState(initial)
  // Read once mounted, so that the server and the browser render the same first.
  useEffect(() => {
    const stored = parseDashboard(window.localStorage.getItem(key))
    if (stored) setValue(stored)
  }, [key])
  const change = useCallback(
    (next: DashboardDef) => {
      setValue(next)
      window.localStorage.setItem(key, JSON.stringify(next))
    },
    [key],
  )
  return [value, change]
}
