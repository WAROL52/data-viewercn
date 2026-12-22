/** The heights the stylesheet of the layouts declares, on the selectors it declares them on. */
import type { Setting } from "./types"

const height = (
  id: string,
  label: string,
  variable: `--${string}`,
  selector: string,
  value: string,
  help?: string,
): Setting => ({
  id,
  group: "density",
  control: "length",
  label,
  variable,
  selector,
  themed: false,
  defaults: { light: value, dark: value },
  // From tighter to much airier than the package's.
  range: [Number.parseFloat(value) * 0.75, Number.parseFloat(value) * 1.75],
  ...(help ? { help } : {}),
})

const ROADMAP = '[data-slot="roadmap"]'
const SECTION = '[data-slot="dashboard-section"]'

export const DENSITY: Setting[] = [
  height(
    "table-head-height",
    "Table : en-tête",
    "--dv-head-height",
    '[data-slot="table"]',
    "2.375rem",
  ),
  height(
    "board-head-height",
    "Board : noms des colonnes",
    "--dv-head-height",
    '[data-slot="board"]',
    "2.75rem",
  ),
  height(
    "board-summed-head-height",
    "Board : noms et sommes",
    "--dv-head-height",
    '[data-slot="board"][data-summed]',
    "4rem",
    "Quand les colonnes affichent une somme.",
  ),
  height("roadmap-row-height", "Roadmap : lignes", "--dv-row-height", ROADMAP, "2.25rem"),
  height(
    "roadmap-head-height",
    "Roadmap : échelle des dates",
    "--dv-head-height",
    ROADMAP,
    "3.25rem",
  ),
  height(
    "roadmap-marked-head-height",
    "Roadmap : échelle avec repères",
    "--dv-head-height",
    `${ROADMAP}:has(.dv-gantt-flags)`,
    "4.125rem",
    "Quand des jalons ou des périodes sont affichés.",
  ),
  height(
    "dashboard-small",
    "Dashboard : section basse",
    "--dv-half",
    `${SECTION}[data-height="s"]`,
    "9rem",
  ),
  height("dashboard-medium", "Dashboard : section moyenne", "--dv-half", SECTION, "14rem"),
  height(
    "dashboard-large",
    "Dashboard : section haute",
    "--dv-half",
    `${SECTION}[data-height="l"]`,
    "20rem",
  ),
]
