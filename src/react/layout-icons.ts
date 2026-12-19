import {
  ChartColumn,
  ChartGantt,
  LayoutDashboard,
  type LucideIcon,
  SquareKanban,
  Table2,
} from "lucide-react"
import type { Layout } from "../model/state.ts"

/** The icon of each layout, on its tab and in the menus. */
export const LAYOUT_ICONS: Record<Layout, LucideIcon> = {
  table: Table2,
  board: SquareKanban,
  roadmap: ChartGantt,
  chart: ChartColumn,
  dashboard: LayoutDashboard,
}
