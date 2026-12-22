"use client"

import { type Choices, OPTIONS } from "../builder/choices"
import { FONTS } from "../builder/fonts"
import { BASE_COLORS, label, THEME_COLORS } from "../builder/palettes"
import { type BuilderState, choose } from "../builder/state"
import { style } from "../builder/styles"
import { type Option, Selector } from "./selector"

const swatch = (id: string, token: string) => (
  <span
    className="builder-swatch"
    style={{ background: (THEME_COLORS[id] ?? BASE_COLORS[id])?.light[token] }}
  />
)

/** A corner as round as the style draws its controls. */
const shape = (id: string) => (
  <span
    className="builder-shape"
    style={{
      borderTopRightRadius: style(id)?.controls?.radius.replace("var(--radius)", "0.45rem"),
    }}
  />
)

const RADIUS_LABELS: Record<string, string> = {
  "": "Auto",
  none: "Aucun",
  small: "Petits",
  medium: "Moyens",
  large: "Grands",
}

const fonts: Option[] = [
  { value: "", label: "Auto" },
  ...FONTS.map((font) => ({ value: font.id, label: font.label })),
]

/** The options of each selector, in words; `""` is what applies when nothing is picked. */
function optionsOf(key: keyof Choices, choices: Choices): Option[] {
  const named = (value: string): Option => {
    if (key === "style") return { value, label: style(value)?.label as string, mark: shape(value) }
    if (key === "radius") return { value, label: RADIUS_LABELS[value] as string }
    if (key === "chart")
      return value
        ? { value, label: label(value), mark: swatch(value, "chart-2") }
        : { value, label: "data-viewercn" }
    if (key === "baseColor")
      return { value, label: label(value), mark: swatch(value, "muted-foreground") }
    // No theme color keeps the base color's.
    const id = value || choices.baseColor
    return { value, label: label(id), mark: swatch(id, "primary") }
  }
  return OPTIONS[key].map(named)
}

const ROWS: [key: keyof Choices, label: string][] = [
  ["style", "Style"],
  ["baseColor", "Couleur de base"],
  ["accent", "Thème"],
  ["chart", "Graphiques"],
  ["heading", "Titres"],
  ["font", "Police"],
  ["radius", "Arrondis"],
]

export function Selectors({
  state,
  side,
  onChange,
}: {
  state: BuilderState
  side: "end" | "bottom"
  onChange: (state: BuilderState) => void
}) {
  const { choices } = state
  return ROWS.map(([key, name]) => (
    <Selector
      key={key}
      label={name}
      side={side}
      value={choices[key]}
      options={key === "font" || key === "heading" ? fonts : optionsOf(key, choices)}
      onChange={(value) => onChange(choose(state, key, value))}
    />
  ))
}
