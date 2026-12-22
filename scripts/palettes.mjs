/**
 * Writes site/builder/palettes.json from shadcn's public registry (shadcn/ui, MIT): the colors only.
 * Run by hand: node scripts/palettes.mjs
 */
import { writeFileSync } from "node:fs"

const BASES = ["neutral", "stone", "zinc", "gray", "slate", "mauve", "olive", "mist", "taupe"]
const THEMES = [
  "amber",
  "blue",
  "cyan",
  "emerald",
  "fuchsia",
  "green",
  "indigo",
  "lime",
  "orange",
  "pink",
  "purple",
  "red",
  "rose",
  "sky",
  "teal",
  "violet",
  "yellow",
]
const TOKENS = [
  "background",
  "foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
]
const ACCENTS = TOKENS.filter((token) => /^(primary|secondary)/.test(token))
const SHADES = [1, 2, 3, 4, 5].map((n) => `chart-${n}`)

const read = async (url) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.json()
}

const pick = (vars, keys) =>
  Object.fromEntries(
    ["light", "dark"].map((mode) => [
      mode,
      Object.fromEntries(keys.map((key) => [key, vars[mode][key]])),
    ]),
  )

const bases = {}
for (const base of BASES) {
  const { cssVarsV4 } = await read(`https://ui.shadcn.com/r/colors/${base}.json`)
  bases[base] = pick(cssVarsV4, [...TOKENS, ...SHADES])
}

const themes = {}
for (const theme of THEMES) {
  const query = `base=ui-sdk&style=nova&baseColor=neutral&theme=${theme}&chartColor=${theme}&iconLibrary=lucide&font=inter&fontHeading=inherit&radius=default&menuColor=default&menuAccent=subtle&template=next`
  const { cssVars } = await read(`https://ui.shadcn.com/init?${query}`)
  themes[theme] = pick(cssVars, [...ACCENTS, ...SHADES])
}

writeFileSync(
  new URL("../site/builder/palettes.json", import.meta.url),
  `${JSON.stringify({ bases, themes }, null, 2)}\n`,
)
