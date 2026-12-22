/**
 * The tokens of a shadcn theme that the layouts and their components paint with. The defaults are
 * shadcn's neutral base color (https://ui.shadcn.com/r/colors/neutral.json).
 */
import type { ContrastPair, Setting } from "./types"

const color = (
  token: string,
  label: string,
  light: string,
  dark: string,
  help?: string,
  contrast?: ContrastPair[],
): Setting => ({
  id: token,
  group: "theme",
  control: "color",
  label,
  variable: `--${token}`,
  themed: true,
  defaults: { light, dark },
  ...(help ? { help } : {}),
  ...(contrast ? { contrast } : {}),
})

const text = (on: string): ContrastPair[] => [{ with: on, min: 4.5 }]

const WHITE = "oklch(1 0 0)"
const INK = "oklch(0.145 0 0)"
const PAPER = "oklch(0.985 0 0)"
const SLATE = "oklch(0.205 0 0)"
const FAINT = "oklch(0.97 0 0)"
const SHADE = "oklch(0.269 0 0)"

export const THEME: Setting[] = [
  color("background", "Fond", WHITE, INK, "Le fond de la page et des vues."),
  color("foreground", "Texte", INK, PAPER, "Le texte courant.", text("background")),
  color("popover", "Fond des menus", WHITE, SLATE, "Menus, panneaux et infobulles."),
  color("popover-foreground", "Texte des menus", INK, PAPER, undefined, text("popover")),
  color(
    "primary",
    "Couleur principale",
    SLATE,
    "oklch(0.922 0 0)",
    "Barres de la roadmap, sélection, boutons pleins.",
  ),
  color("primary-foreground", "Texte sur la principale", PAPER, SLATE, undefined, text("primary")),
  color("secondary", "Couleur secondaire", FAINT, SHADE),
  color(
    "secondary-foreground",
    "Texte sur la secondaire",
    SLATE,
    PAPER,
    undefined,
    text("secondary"),
  ),
  color("muted", "Surface discrète", FAINT, SHADE, "Têtes de colonnes, colonnes du board."),
  color(
    "muted-foreground",
    "Texte discret",
    "oklch(0.556 0 0)",
    "oklch(0.708 0 0)",
    "Textes secondaires, axes.",
    [
      { with: "background", min: 4.5 },
      { with: "muted", min: 4.5 },
    ],
  ),
  color("accent", "Surface survolée", FAINT, SHADE),
  color("accent-foreground", "Texte survolé", SLATE, PAPER, undefined, text("accent")),
  color(
    "destructive",
    "Erreurs",
    "oklch(0.577 0.245 27.325)",
    "oklch(0.704 0.191 22.216)",
    "Erreurs, colonne au-delà de sa limite.",
    text("background"),
  ),
  color(
    "border",
    "Bords",
    "oklch(0.922 0 0)",
    "oklch(1 0 0 / 10%)",
    "Cellules, cartes, grille des graphiques.",
  ),
  color(
    "input",
    "Bords des champs",
    "oklch(0.922 0 0)",
    "oklch(1 0 0 / 15%)",
    "Le bord qui fait voir un contrôle.",
    [{ with: "background", min: 3 }],
  ),
  color(
    "ring",
    "Anneau de focus",
    "oklch(0.708 0 0)",
    "oklch(0.556 0 0)",
    "Ce qui montre où est le clavier.",
    [{ with: "background", min: 3 }],
  ),
]

export const SHAPE: Setting[] = [
  {
    id: "radius",
    group: "shape",
    control: "length",
    label: "Arrondis",
    help: "À 0, tout devient anguleux.",
    variable: "--radius",
    themed: false,
    defaults: { light: "0.625rem", dark: "0.625rem" },
    range: [0, 1.5],
  },
  {
    id: "font",
    group: "shape",
    control: "font",
    label: "Police",
    help: "Les vues héritent la police de la page.",
    property: "font-family",
    selector: "body",
    themed: false,
    defaults: { light: "", dark: "" },
  },
]
