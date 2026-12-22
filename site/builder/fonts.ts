/** The fonts shadcn offers, each self-hosted by the preview through Fontsource. */
export type FontKind = "sans" | "serif" | "mono"

export interface Font {
  id: string
  label: string
  kind: FontKind
  /** A variable font, under `@fontsource-variable`. */
  variable: boolean
}

const font = (id: string, label: string, kind: FontKind = "sans", variable = true): Font => ({
  id,
  label,
  kind,
  variable,
})

export const FONTS: readonly Font[] = [
  font("inter", "Inter"),
  font("noto-sans", "Noto Sans"),
  font("nunito-sans", "Nunito Sans"),
  font("figtree", "Figtree"),
  font("roboto", "Roboto"),
  font("raleway", "Raleway"),
  font("dm-sans", "DM Sans"),
  font("public-sans", "Public Sans"),
  font("outfit", "Outfit"),
  font("jetbrains-mono", "JetBrains Mono", "mono"),
  font("geist", "Geist"),
  font("geist-mono", "Geist Mono", "mono"),
  font("lora", "Lora", "serif"),
  font("merriweather", "Merriweather", "serif"),
  font("playfair-display", "Playfair Display", "serif"),
  font("noto-serif", "Noto Serif", "serif"),
  font("roboto-slab", "Roboto Slab", "serif"),
  font("oxanium", "Oxanium"),
  font("manrope", "Manrope"),
  font("space-grotesk", "Space Grotesk"),
  font("montserrat", "Montserrat"),
  font("ibm-plex-sans", "IBM Plex Sans"),
  font("source-sans-3", "Source Sans 3"),
  font("instrument-sans", "Instrument Sans"),
  font("eb-garamond", "EB Garamond", "serif"),
  font("instrument-serif", "Instrument Serif", "serif", false),
]

const FALLBACK: Record<FontKind, string> = {
  sans: "sans-serif",
  serif: "serif",
  mono: "monospace",
}

export const fontById = (id: string): Font | undefined => FONTS.find((f) => f.id === id)

/** The package a project or the preview installs it from. */
export const fontPackage = (f: Font): string =>
  `${f.variable ? "@fontsource-variable" : "@fontsource"}/${f.id}`

export function fontStack(id: string): string | undefined {
  const f = fontById(id)
  return f && `"${f.label}${f.variable ? " Variable" : ""}", ${FALLBACK[f.kind]}`
}
