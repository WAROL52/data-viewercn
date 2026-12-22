/**
 * shadcn's base and theme colors, as data: `scripts/palettes.mjs` refreshes `palettes.json` from the
 * public registry (shadcn/ui, MIT).
 */
import data from "./palettes.json"
import type { Mode } from "./registry"

export type Palette = Record<Mode, Record<string, string>>

export const BASE_COLORS: Record<string, Palette> = data.bases
export const THEME_COLORS: Record<string, Palette> = data.themes

export const label = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1)
