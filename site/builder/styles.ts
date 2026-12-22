/**
 * shadcn's styles, as data. shadcn draws them with the classes of its components, which belong to the
 * project; data-viewercn draws them with the variables of its stylesheet. `values` sets those
 * variables; `controls` is how the preview approximates the style's components, which the guide
 * installs for real with `shadcn init --preset`. Nova is the package as it is.
 */
export interface Controls {
  height: string
  radius: string
  text: string
  /** How a text field is drawn. */
  field: "outline" | "soft" | "filled" | "underline"
  caps?: boolean
  shadow?: string
}

export interface Style {
  id: string
  label: string
  description: string
  /** By setting id. */
  values: Record<string, string>
  controls?: Controls
  /** The fonts the style is made for, when the font isn't chosen. */
  font?: string
  heading?: string
}

const SHADOW = {
  xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  sm: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
  md: "0 4px 12px -2px rgb(0 0 0 / 0.12), 0 2px 4px -2px rgb(0 0 0 / 0.08)",
}

/** Heights of the table and the roadmap: rows, then heads. */
const rows = (table: string, board: string, roadmap: string): Record<string, string> => ({
  "table-head-height": table,
  "board-head-height": board,
  "roadmap-row-height": roadmap,
})

export const STYLES: readonly Style[] = [
  {
    id: "vega",
    label: "Vega",
    description: "Le shadcn classique",
    values: {
      "dv-gap": "1rem",
      "dv-card-radius": "calc(var(--radius) * 1.4)",
      "dv-card-padding": "0.75rem 0.875rem",
      "dv-card-shadow": SHADOW.xs,
      ...rows("2.75rem", "3rem", "2.5rem"),
    },
    controls: {
      height: "2.25rem",
      radius: "calc(var(--radius) * 0.8)",
      text: "0.875rem",
      field: "outline",
      shadow: SHADOW.xs,
    },
  },
  { id: "nova", label: "Nova", description: "Compact, celui du paquet", values: {} },
  {
    id: "maia",
    label: "Maia",
    description: "Doux et aéré",
    font: "figtree",
    values: {
      radius: "1rem",
      "dv-gap": "1rem",
      "dv-frame-radius": "var(--radius)",
      "dv-card-radius": "calc(var(--radius) * 1.25)",
      "dv-card-padding": "0.875rem 1rem",
      ...rows("2.75rem", "3rem", "2.5rem"),
    },
    controls: { height: "2.25rem", radius: "999px", text: "0.875rem", field: "soft" },
  },
  {
    id: "lyra",
    label: "Lyra",
    description: "Carré, police à chasse fixe",
    font: "jetbrains-mono",
    values: {
      radius: "0rem",
      "dv-text": "0.75rem",
      "dv-gap": "0.5rem",
      "dv-badge-radius": "0px",
      "dv-bar-radius": "0px",
      ...rows("2rem", "2.5rem", "2rem"),
    },
    controls: { height: "2rem", radius: "0px", text: "0.75rem", field: "outline" },
  },
  {
    id: "mira",
    label: "Mira",
    description: "Dense",
    values: {
      radius: "0.45rem",
      "dv-text": "0.75rem",
      "dv-gap": "0.5rem",
      "dv-card-padding": "0.375rem 0.5rem",
      ...rows("1.875rem", "2.25rem", "1.75rem"),
    },
    controls: { height: "1.75rem", radius: "var(--radius)", text: "0.75rem", field: "soft" },
  },
  {
    id: "luma",
    label: "Luma",
    description: "Très arrondi, ombres larges",
    values: {
      radius: "1.25rem",
      "dv-gap": "1rem",
      "dv-frame-radius": "var(--radius)",
      "dv-card-radius": "var(--radius)",
      "dv-card-padding": "0.875rem 1rem",
      "dv-card-shadow": SHADOW.md,
      ...rows("2.75rem", "3rem", "2.5rem"),
    },
    controls: {
      height: "2.25rem",
      radius: "999px",
      text: "0.875rem",
      field: "filled",
      shadow: SHADOW.xs,
    },
  },
  {
    id: "sera",
    label: "Sera",
    description: "Éditorial : capitales et empattements",
    font: "noto-sans",
    heading: "playfair-display",
    values: {
      radius: "0rem",
      "dv-text": "0.8125rem",
      "dv-gap": "1.25rem",
      "dv-badge-radius": "0px",
      "dv-bar-radius": "0px",
      "dv-card-padding": "1rem",
      "dv-card-shadow": SHADOW.sm,
      "dv-label-weight": "600",
      "dv-label-transform": "uppercase",
      "dv-label-tracking": "0.08em",
      ...rows("3rem", "3.25rem", "2.75rem"),
    },
    controls: { height: "2.5rem", radius: "0px", text: "0.75rem", field: "underline", caps: true },
  },
  {
    id: "rhea",
    label: "Rhea",
    description: "Rond et compact",
    values: {
      radius: "1rem",
      "dv-frame-radius": "var(--radius)",
      "dv-card-radius": "min(calc(var(--radius) * 1.5), 24px)",
      "dv-card-padding": "0.625rem 0.875rem",
      "dv-card-shadow": SHADOW.sm,
    },
    controls: { height: "2rem", radius: "999px", text: "0.875rem", field: "filled" },
  },
]

export const style = (id: string): Style | undefined => STYLES.find((s) => s.id === id)
