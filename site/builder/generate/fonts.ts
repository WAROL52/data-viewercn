/** The fonts a configuration asks for, and how a project loads them. */
import { FONTS, type Font, fontPackage, fontStack } from "../fonts"
import { type BuilderState, effective } from "../state"

export interface Chosen {
  setting: "font" | "dv-heading-font"
  /** The custom property next/font writes. */
  variable: "--font-dv-body" | "--font-dv-heading"
  constant: "body" | "heading"
  font: Font
}

const SLOTS = [
  { setting: "font", variable: "--font-dv-body", constant: "body" },
  { setting: "dv-heading-font", variable: "--font-dv-heading", constant: "heading" },
] as const

/** The fonts of the builder in use: what a project wrote itself is left to it. */
export const chosenFonts = (state: BuilderState): Chosen[] =>
  SLOTS.flatMap((slot) => {
    const value = effective(state, slot.setting, "light")
    const font = FONTS.find((f) => fontStack(f.id) === value)
    return font ? [{ ...slot, font }] : []
  })

export function nextFonts(chosen: Chosen[]): string {
  const name = ({ font }: Chosen) => font.label.replaceAll(" ", "_")
  const names = [...new Set(chosen.map(name))].join(", ")
  const loaded = chosen.map((c) => {
    const weight = c.font.variable ? "" : 'weight: "400", '
    return `const ${c.constant} = ${name(c)}({ ${weight}subsets: ["latin"], variable: "${c.variable}" })\n`
  })
  const classes = chosen.map((c) => `\${${c.constant}.variable}`).join(" ")
  return [
    `import { ${names} } from "next/font/google"\n`,
    loaded.join(""),
    `// In the root layout:\n// <html lang="…" className={\`${classes}\`}>\n`,
  ].join("\n")
}

export const fontPackages = (chosen: Chosen[]): string[] => [
  ...new Set(chosen.map((c) => fontPackage(c.font))),
]
