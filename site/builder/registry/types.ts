/**
 * One description of each setting: the builder's controls, the CSS it writes and its guide all come
 * from here. A setting added to the package is added here, and the coherence test says when.
 */
export type Mode = "light" | "dark"

export const GROUPS = {
  theme: "Couleurs",
  shape: "Police et arrondis",
  density: "Densité",
  palette: "Palette des graphiques",
  scale: "Dégradés et zones",
  style: "Détails du style",
} as const

export type GroupId = keyof typeof GROUPS

export type Control = "color" | "length" | "font" | "text"

/** A contrast to keep: against the background another setting paints (WCAG 1.4.3 and 1.4.11). */
export interface ContrastPair {
  with: string
  min: 4.5 | 3
}

export interface Setting {
  id: string
  group: GroupId
  control: Control
  label: string
  help?: string
  /** The CSS custom property it sets. */
  variable?: `--${string}`
  /** Or a plain CSS property. */
  property?: string
  /** Where it is set, when not on the root of the theme. */
  selector?: string
  /** One value for each of the light and dark modes. */
  themed: boolean
  /** What applies when the project says nothing; empty when nothing does. */
  defaults: Record<Mode, string>
  contrast?: ContrastPair[]
  /** What a slider of a length goes through, in rem. */
  range?: [min: number, max: number]
}
