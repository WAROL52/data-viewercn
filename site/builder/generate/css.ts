/** The stylesheet of a state: what to add to a project, and what the preview paints with. */
import { controlsCss } from "../controls"
import { type Mode, SETTINGS, type Setting } from "../registry"
import { type BuilderState, DEFAULTS, effective, importedTheme, writtenIds } from "../state"
import { style } from "../styles"
import { chosenFonts } from "./fonts"

export interface CssOptions {
  /** How the project turns dark: the `.dark` class of shadcn, or the system's preference. */
  dark?: "class" | "media"
}

type Declaration = [selector: string, property: string, value: string]

const block = (selector: string, lines: string[], indent = ""): string =>
  `${indent}${selector} {\n${lines.map((line) => `${indent}  ${line};\n`).join("")}${indent}}\n`

/** One rule for each selector, in the order the selectors first come. */
const rules = (declarations: Declaration[]): string[] => {
  const bySelector = new Map<string, string[]>()
  for (const [selector, property, value] of declarations) {
    const lines = bySelector.get(selector) ?? []
    bySelector.set(selector, [...lines, `${property}: ${value}`])
  }
  return [...bySelector].map(([selector, lines]) => block(selector, lines))
}

const propertyOf = (s: Setting): string => (s.variable ?? s.property) as string

/**
 * Only what differs from what the application has. A themed setting changed in one mode is written
 * for both: a `:root` rule added after a theme also beats its `.dark` rule.
 */
export function toCss(state: BuilderState, { dark = "class" }: CssOptions = {}): string {
  const ids = new Set(writtenIds(state))
  const changed = SETTINGS.filter((s) => ids.has(s.id))
  // next/font names a font by a variable of its own.
  const named = new Map<string, string>(
    state.project.framework === "next"
      ? chosenFonts(state).map((c) => [c.setting, `var(${c.variable})`])
      : [],
  )
  const light = rules(
    changed.map((s) => [
      s.selector ?? ":root",
      propertyOf(s),
      named.get(s.id) ?? effective(state, s.id, "light"),
    ]),
  )
  const themed = changed
    .filter((s) => s.themed)
    .map((s) => `${propertyOf(s)}: ${effective(state, s.id, "dark")}`)
  const darkRule =
    themed.length === 0
      ? []
      : dark === "class"
        ? [block(".dark", themed)]
        : [`@media (prefers-color-scheme: dark) {\n${block(":root", themed, "  ")}}\n`]
  const [root, ...others] = light
  return [root, ...darkRule, ...others].filter(Boolean).join("\n")
}

/**
 * The whole theme of one mode, for the preview: its own page has a theme, which this one must beat.
 * The heights and the font are only said when they aren't the package's, so that its rules show.
 */
export function previewCss(state: BuilderState, mode: Mode): string {
  const imported = importedTheme(state)
  // The application's own variables, which its theme may refer to.
  const own = mode === "dark" ? { ...imported.light, ...imported.dark } : imported.light
  const root = new Map(Object.entries(own))
  const others: Declaration[] = []
  for (const s of SETTINGS) {
    const value = effective(state, s.id, mode)
    // Nothing to say: an empty custom property would not fall back.
    if (value === "") continue
    if (!s.selector && s.variable) root.set(s.variable, value)
    else if (value !== DEFAULTS[mode][s.id])
      others.push([s.selector as string, propertyOf(s), value])
  }
  const lines = [`color-scheme: ${mode}`, ...[...root].map(([name, value]) => `${name}: ${value}`)]
  const controls = controlsCss(style(state.choices.style)?.controls)
  return [block(":root:root", lines), ...rules(others), controls].filter(Boolean).join("\n")
}
