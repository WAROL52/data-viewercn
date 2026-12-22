import { PALETTE, SCALES } from "./charts"
import { DENSITY } from "./density"
import { STYLE } from "./style"
import { SHAPE, THEME } from "./theme"
import type { Setting } from "./types"

export { MESSAGE_GROUPS, type MessageGroup, messageGroups } from "./language"
export * from "./types"

export const SETTINGS: readonly Setting[] = [
  ...THEME,
  ...SHAPE,
  ...DENSITY,
  ...PALETTE,
  ...SCALES,
  ...STYLE,
]

const byId = new Map(SETTINGS.map((s) => [s.id, s]))

export const setting = (id: string): Setting | undefined => byId.get(id)

/** Variables the package reads that are not settings: it computes them as it draws. */
export const INTERNAL_VARIABLES: Record<string, string> = {
  "--dv-col": "place d'un bloc dans sa section",
  "--dv-color": "couleur de l'option affichée",
  "--dv-columns": "nombre de colonnes du board",
  "--dv-flag-lane": "bande des repères de la roadmap",
  "--dv-row": "place d'un bloc dans sa section",
  "--dv-side": "largeur de la colonne des titres de la roadmap",
  "--dv-template": "colonnes de la table",
  "--dv-width": "largeur de l'échelle de la roadmap",
  "--drag-x": "déplacement en cours",
  "--drag-y": "déplacement en cours",
}
