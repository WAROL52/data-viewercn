/** Ready-made sets of values: data, applied like any change and undone like one. */
import { type BuilderState, setValue } from "../state"
import type { Mode } from "./types"

export interface Preset {
  id: string
  name: string
  /** Values by setting id; those that don't change with the mode are under `light`. */
  values: { light: Record<string, string>; dark?: Record<string, string> }
}

const accent = (
  id: string,
  name: string,
  [light, ring]: [string, string],
  dark: string,
): Preset => ({
  id,
  name,
  values: {
    light: { primary: light, "primary-foreground": "#ffffff", ring },
    dark: { primary: dark, "primary-foreground": "#0a0a0a", ring: dark },
  },
})

const heights = (id: string, name: string, radius: string, rem: number[]): Preset => {
  const ids = [
    "table-head-height",
    "board-head-height",
    "board-summed-head-height",
    "roadmap-row-height",
    "roadmap-head-height",
    "roadmap-marked-head-height",
    "dashboard-small",
    "dashboard-medium",
    "dashboard-large",
  ]
  return {
    id,
    name,
    values: {
      light: { radius, ...Object.fromEntries(ids.map((id, i) => [id, `${rem[i]}rem`])) },
    },
  }
}

export const PRESETS: Preset[] = [
  accent("blue", "Accent bleu", ["#1d4ed8", "#2563eb"], "#60a5fa"),
  accent("violet", "Accent violet", ["#6d28d9", "#7c3aed"], "#a78bfa"),
  accent("green", "Accent vert", ["#15803d", "#15803d"], "#4ade80"),
  {
    id: "contrast",
    name: "Contraste renforcé",
    values: {
      light: {
        foreground: "#000000",
        "muted-foreground": "#404040",
        border: "#737373",
        input: "#525252",
        ring: "#171717",
      },
      dark: {
        foreground: "#ffffff",
        "muted-foreground": "#d4d4d4",
        border: "#737373",
        input: "#a3a3a3",
        ring: "#e5e5e5",
      },
    },
  },
  heights("compact", "Compact", "0.375rem", [2, 2.25, 3.25, 1.875, 2.75, 3.5, 7, 11, 16]),
  heights("airy", "Aéré", "0.875rem", [3, 3.5, 5, 2.75, 4, 5, 11, 17, 25]),
]

export function applyPreset(state: BuilderState, id: string): BuilderState {
  const preset = PRESETS.find((p) => p.id === id)
  if (!preset) return state
  let next = state
  for (const mode of ["light", "dark"] satisfies Mode[])
    for (const [setting, value] of Object.entries(preset.values[mode] ?? {}))
      next = setValue(next, setting, mode, value)
  return next
}
