/** The texts of the viewer, by family: the keys are read from the package, never copied. */
import { en, type MessageKey } from "../../../src/model/i18n"

export const MESSAGE_GROUPS: Record<string, string> = {
  layout: "Noms des vues",
  search: "Recherche",
  toolbar: "Barre d'outils",
  common: "Textes communs",
  edit: "Édition",
  dashboard: "Dashboard",
  board: "Board",
  agg: "Agrégats",
  tabs: "Vues enregistrées",
  roadmap: "Roadmap",
  calendar: "Calendrier et repères",
  zoom: "Zoom",
  chart: "Graphiques",
  actions: "Actions de l'en-tête",
  height: "Hauteurs",
  detail: "Détail d'un élément",
  table: "Table",
  lines: "Lignes et groupes",
  filter: "Filtres",
  slice: "Panneau de répartition",
  column: "Menu des colonnes",
}

export interface MessageGroup {
  id: string
  label: string
  keys: MessageKey[]
}

export function messageGroups(): MessageGroup[] {
  const keys = Object.keys(en) as MessageKey[]
  return Object.entries(MESSAGE_GROUPS).map(([id, label]) => ({
    id,
    label,
    keys: keys.filter((key) => key.split(".")[0] === id),
  }))
}
