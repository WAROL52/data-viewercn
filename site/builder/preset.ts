/**
 * The code a configuration goes by. `d`, then the selectors as a number in base 62; what else was
 * changed follows a dot, compressed. shadcn's own codes (`a…`, `b…`) set the selectors too.
 */
import { type Choices, DEFAULT_CHOICES, type OPTIONS, readChoices } from "./choices"
import { decodeShare, encodeShare } from "./share"
import { type BuilderState, INITIAL, serialize } from "./state"
import { style } from "./styles"

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
const VERSION = "d"

const words = (text: string): string[] => text.split(" ")
const blank = (text: string): string[] => ["", ...words(text)]

const BASES = words("neutral stone zinc gray slate mauve olive mist taupe")
const THEMES = words(
  "amber blue cyan emerald fuchsia green indigo lime orange pink purple red rose sky teal violet yellow",
)
const FONT_IDS = words(
  "inter noto-sans nunito-sans figtree roboto raleway dm-sans public-sans outfit jetbrains-mono geist geist-mono lora merriweather playfair-display noto-serif roboto-slab oxanium manrope space-grotesk montserrat ibm-plex-sans source-sans-3 instrument-sans eb-garamond instrument-serif",
)

/**
 * The place of each option in a code. Frozen: a new option goes at the end of its list, so that a
 * code given keeps its meaning.
 */
export const CODE_TABLES: Record<keyof typeof OPTIONS, readonly string[]> = {
  style: words("nova vega maia lyra mira luma sera rhea"),
  baseColor: BASES,
  accent: ["", ...THEMES],
  chart: ["", ...BASES, ...THEMES],
  font: ["", ...FONT_IDS],
  heading: ["", ...FONT_IDS],
  radius: blank("none small medium large"),
}

/** Each selector takes this many places of the number: room for 64 options. */
const ROOM = 64
const KEYS = Object.keys(CODE_TABLES) as (keyof Choices)[]

const toDigits = (value: number): string =>
  (value >= DIGITS.length ? toDigits(Math.floor(value / DIGITS.length)) : "") +
  DIGITS[value % DIGITS.length]

const fromDigits = (text: string): number =>
  [...text].reduce((value, digit) => value * DIGITS.length + DIGITS.indexOf(digit), 0)

const pack = (indices: number[], room: number[]): number =>
  indices.reduceRight((value, index, at) => value * (room[at] as number) + index, 0)

const unpack = (value: number, room: number[]): { indices: number[]; left: number } => {
  let left = value
  const indices = room.map((size) => {
    const index = left % size
    left = Math.floor(left / size)
    return index
  })
  return { indices, left }
}

const ours = KEYS.map(() => ROOM)

const head = (choices: Choices): string =>
  VERSION +
  toDigits(
    pack(
      KEYS.map((key) => CODE_TABLES[key].indexOf(choices[key])),
      ours,
    ),
  )

function readHead(text: string): Choices | undefined {
  const { indices, left } = unpack(fromDigits(text), ours)
  if (
    left > 0 ||
    indices.some((index, at) => index >= CODE_TABLES[KEYS[at] as keyof Choices].length)
  )
    return undefined
  return Object.fromEntries(
    KEYS.map((key, at) => [key, CODE_TABLES[key][indices[at] as number]]),
  ) as unknown as Choices
}

export async function presetCode(state: BuilderState): Promise<string> {
  const rest = { ...state, choices: DEFAULT_CHOICES }
  const short = head(state.choices)
  return serialize(rest) === serialize(INITIAL) ? short : `${short}.${await encodeShare(rest)}`
}

/* shadcn's layout of a code (`shadcn/preset`, MIT): how many places each of its choices takes. */
const THEIR_ROOM = [8, 8, 16, 64, 64, 64, 64, 64, 64, 32]
const THEIR_STYLES = words("nova vega maia lyra mira luma sera rhea")
const THEIR_BASES = words("neutral stone zinc gray mauve olive mist taupe")
const THEIR_THEMES = words(
  "neutral stone zinc gray amber blue cyan emerald fuchsia green indigo lime orange pink purple red rose sky teal violet yellow mauve olive mist taupe",
)
const THEIR_RADII = words("default none small medium large")
const THEIR_CHARTLESS: Record<string, string> = {
  neutral: "blue",
  stone: "lime",
  zinc: "amber",
  mauve: "emerald",
  olive: "violet",
  mist: "rose",
  taupe: "cyan",
}

/** The font shadcn's preset of a style comes with, when data-viewercn leaves it to the project. */
const fontOf = (choices: Choices): string => choices.font || (style(choices.style)?.font ?? "geist")

/** The code of `shadcn init --preset` that installs components like these. */
export function shadcnCode(choices: Choices): string {
  const at = (table: readonly string[], value: string) => Math.max(table.indexOf(value), 0)
  const theme = choices.accent || choices.baseColor
  const heading = choices.heading || (style(choices.style)?.heading ?? "")
  const indices = [
    0,
    0,
    at(THEIR_RADII, choices.radius || "default"),
    at(FONT_IDS, fontOf(choices)),
    0,
    at(THEIR_THEMES, theme),
    at(THEIR_BASES, choices.baseColor),
    at(THEIR_STYLES, choices.style),
    at(THEIR_THEMES, choices.chart || theme),
    at(["inherit", ...FONT_IDS], heading || "inherit"),
  ]
  return `b${toDigits(pack(indices, THEIR_ROOM))}`
}

export function fromShadcn(code: string): Choices {
  // An `a` code is older: it has no chart color nor heading font.
  const { indices } = unpack(fromDigits(code.slice(1)), THEIR_ROOM)
  const value = (table: readonly string[], at: number): string =>
    table[indices[at] as number] ?? (table[0] as string)
  const look = value(THEIR_STYLES, 7)
  const baseColor = value(THEIR_BASES, 6)
  const theme = value(THEIR_THEMES, 5)
  const chart = code.startsWith("a") ? (THEIR_CHARTLESS[theme] ?? theme) : value(THEIR_THEMES, 8)
  const font = value(FONT_IDS, 3)
  const heading = value(["inherit", ...FONT_IDS], 9)
  const signature = style(look)
  return readChoices({
    style: look,
    baseColor,
    accent: theme === baseColor ? "" : theme,
    chart: chart === theme ? "" : chart,
    font: font === (signature?.font ?? "geist") ? "" : font,
    heading: heading === "inherit" || heading === signature?.heading ? "" : heading,
    radius: value(THEIR_RADII, 2),
  })
}

export type PresetRead = { state: BuilderState } | { error: "invalid" | "version" }

/** What `text` names, opened over `current`; what a short code doesn't say stays. */
export async function readPreset(text: string, current: BuilderState): Promise<PresetRead> {
  const found = text
    .trim()
    .replace(/^.*#p=/, "")
    .replace(/^--preset\s+/, "")
  const match = /^([a-z])([0-9A-Za-z]{1,10})(?:\.([\w-]+))?$/.exec(found)
  if (!match) return { error: "invalid" }
  const [, version, digits, rest] = match as unknown as [string, string, string, string?]
  const look = { ...current, values: INITIAL.values }
  if (version === "a" || version === "b")
    return { state: { ...look, choices: fromShadcn(`${version}${digits}`) } }
  if (version !== VERSION) return { error: "version" }
  const choices = readHead(digits)
  if (!choices) return { error: "invalid" }
  if (rest === undefined) return { state: { ...look, choices } }
  const carried = await decodeShare(rest)
  return carried ? { state: { ...carried, choices } } : { error: "invalid" }
}

/** The address that opens this configuration: the code is after the `#`, which no server sees. */
export const linkOf = async (address: string, state: BuilderState): Promise<string> =>
  `${address.replace(/[?#].*$/, "")}#p=${await presetCode(state)}`
