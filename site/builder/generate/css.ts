/** The stylesheet of a state: what to add to a project, and what the preview paints with. */
import { type Mode, SETTINGS, type Setting } from "../registry"
import { type BuilderState, DEFAULTS, effective, INITIAL, type Theme } from "../state"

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
 * Only what differs from the base. A themed setting changed in one mode is written for both: a
 * `:root` rule added after a theme also beats its `.dark` rule.
 */
export function toCss(
  state: BuilderState,
  { dark = "class" }: CssOptions = {},
  base: Theme = DEFAULTS,
): string {
  const changed = SETTINGS.filter((s) =>
    (["light", "dark"] as const).some(
      (mode) => effective(state, s.id, mode, base) !== effective(INITIAL, s.id, mode, base),
    ),
  )
  const light = rules(
    changed.map((s) => [
      s.selector ?? ":root",
      propertyOf(s),
      effective(state, s.id, "light", base),
    ]),
  )
  const themed = changed
    .filter((s) => s.themed)
    .map((s) => `${propertyOf(s)}: ${effective(state, s.id, "dark", base)}`)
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
 * The heights and the font are only said once changed, so that the package's own rules show.
 */
export function previewCss(state: BuilderState, mode: Mode, base: Theme = DEFAULTS): string {
  const root: string[] = [`color-scheme: ${mode}`]
  const others: Declaration[] = []
  for (const s of SETTINGS) {
    const value = effective(state, s.id, mode, base)
    if (!s.selector && s.variable) root.push(`${s.variable}: ${value}`)
    else if (value !== effective(INITIAL, s.id, mode, base))
      others.push([s.selector as string, propertyOf(s), value])
  }
  return [block(":root:root", root), ...rules(others)].join("\n")
}
