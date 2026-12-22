/**
 * What a style changes in the layouts beyond radius, font and heights. Each default is empty: the
 * stylesheet's own fallback applies, which differs from one element to the next.
 */
import type { Control, Setting } from "./types"

const style = (id: string, label: string, control: Control = "text", help?: string): Setting => ({
  id,
  group: "style",
  control,
  label,
  variable: `--${id}`,
  themed: false,
  defaults: { light: "", dark: "" },
  ...(help ? { help } : {}),
})

export const STYLE: Setting[] = [
  style("dv-text", "Taille du texte des vues", "text", "Par exemple 0.75rem."),
  style("dv-gap", "Espace entre les zones"),
  style(
    "dv-frame-radius",
    "Arrondi des cadres",
    "text",
    "Cadre de la table et de la roadmap, colonnes du board.",
  ),
  style("dv-card-radius", "Arrondi des cartes et des blocs"),
  style("dv-card-padding", "Marge intérieure des cartes"),
  style("dv-card-shadow", "Ombre des cartes et des blocs"),
  style("dv-badge-radius", "Arrondi des pastilles"),
  style("dv-bar-radius", "Arrondi des barres de la roadmap"),
  style("dv-label-weight", "Graisse des libellés"),
  style("dv-label-transform", "Casse des libellés"),
  style("dv-label-tracking", "Interlettrage des libellés"),
  style("dv-heading-font", "Police des titres", "font"),
]
