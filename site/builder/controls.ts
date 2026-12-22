/**
 * The components of a project are drawn by its own shadcn style. The preview's are Nova's: this is
 * how it approximates another one, over the classes and slots those components carry.
 */
import type { Controls } from "./styles"

// A cell of the table is a button too, and holds the application's data: it keeps its own look.
const BUTTON = '[class*="group/button"]:not([data-slot="table-cell"] > *)'
const FIELD =
  ':is([data-slot="input-group"], input[data-slot="input"], textarea[data-slot="textarea"])'
const POPUP = ':is([role="menu"], [role="dialog"], [data-slot="popover-content"])'
const ITEM = ':is([role^="menuitem"], [role="option"], [data-slot="tabs-tab"])'

const FIELDS: Record<Controls["field"], string[]> = {
  outline: [],
  soft: ["background: color-mix(in oklab, var(--input) 30%, transparent)"],
  filled: [
    "border-color: transparent",
    "background: color-mix(in oklab, var(--input) 50%, transparent)",
  ],
  underline: [
    "border-color: transparent",
    "border-bottom-color: var(--input)",
    "border-radius: 0",
    "background: transparent",
  ],
}

const rule = (selector: string, lines: string[]): string =>
  `${selector} {\n${lines.map((line) => `  ${line};\n`).join("")}}\n`

export function controlsCss(controls: Controls | undefined): string {
  if (!controls) return ""
  const { height, radius, text, field, caps, shadow } = controls
  const type = [
    `font-size: ${text}`,
    ...(caps ? ["text-transform: uppercase", "letter-spacing: 0.08em", "font-weight: 600"] : []),
  ]
  // A popup is not a pill: its corners stop growing.
  const round = `min(${radius}, 1.25rem)`
  return [
    rule(BUTTON, [
      `height: ${height}`,
      `min-width: ${height}`,
      `border-radius: ${radius}`,
      ...type,
    ]),
    rule(FIELD, [
      `min-height: ${height}`,
      `border-radius: ${round}`,
      ...(shadow ? [`box-shadow: ${shadow}`] : []),
      ...FIELDS[field],
    ]),
    rule('[data-slot="tabs-list"]', [`border-radius: ${round}`]),
    rule(ITEM, [`border-radius: ${round}`, ...type]),
    rule(POPUP, [`border-radius: ${round}`]),
  ].join("")
}
