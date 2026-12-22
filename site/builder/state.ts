/**
 * What the builder holds: only what differs from where it starts. Every change is a function from a
 * state to the next; the same text goes to the browser's storage and comes back through `restore`.
 */
import { en, fr, type MessageKey, type Messages } from "../../src/model/i18n"
import { parseState, serializeState } from "../../src/model/state"
import { type Choices, choiceValues, DEFAULT_CHOICES, readChoices } from "./choices"
import { type BuilderData, readData } from "./data"
import { DEFAULT_FIELDS } from "./generate/fields"
import { DEFAULT_PROJECT, type Project, readProject } from "./project"
import { type Mode, SETTINGS, type Setting, setting } from "./registry"
import { type ImportedTheme, parseTheme } from "./theme-import"
import { isSafeValue } from "./values"

export const STATE_VERSION = 1

export type Values = Record<string, string>
export type Theme = Record<Mode, Values>
export type Overrides = Partial<Record<MessageKey, string>>

export interface BuilderState {
  version: typeof STATE_VERSION
  /** What the sidebar's selectors hold. */
  choices: Choices
  /** By setting id. A setting that isn't themed has its value under `light`. */
  values: Theme
  locale: string
  /** The changed texts of each locale, so that switching loses nothing. */
  messages: Record<string, Overrides>
  /** The stylesheet the application already has, as it was pasted. */
  theme: string
  project: Project
  /** The application's fields and sample rows; `null` for the example's. */
  data: BuilderData | null
  /** The view a visit opens on, as URL params; `""` for the package's. */
  start: string
}

export const INITIAL: BuilderState = {
  version: STATE_VERSION,
  choices: DEFAULT_CHOICES,
  values: { light: {}, dark: {} },
  locale: "en",
  messages: {},
  theme: "",
  project: DEFAULT_PROJECT,
  data: null,
  start: "",
}

const defaultsOf = (mode: Mode): Values =>
  Object.fromEntries(SETTINGS.map((s) => [s.id, s.defaults[mode]]))

export const DEFAULTS: Theme = { light: defaultsOf("light"), dark: defaultsOf("dark") }

/** A large paste is kept in the browser with the rest: a theme is far under this. */
const THEME_LIMIT = 100_000

let read: { css: string; theme: ImportedTheme; base: Theme } | undefined

/** The pasted stylesheet, read once for each text. */
function reading(state: BuilderState): { theme: ImportedTheme; base: Theme } {
  if (read?.css !== state.theme) {
    const theme = parseTheme(state.theme)
    const from = (s: Setting, mode: Mode): string => {
      const property = (s.variable ?? s.property) as string
      if (s.selector) return theme.rules[s.selector]?.[property] ?? s.defaults[mode]
      // As the cascade does: what the dark theme doesn't say, it takes from the light one.
      const said =
        mode === "dark" ? (theme.dark[property] ?? theme.light[property]) : theme.light[property]
      return said ?? s.defaults[mode]
    }
    const values = (mode: Mode) =>
      Object.fromEntries(SETTINGS.map((s) => [s.id, from(s, s.themed ? mode : "light")]))
    read = { css: state.theme, theme, base: { light: values("light"), dark: values("dark") } }
  }
  return read
}

export const importedTheme = (state: BuilderState): ImportedTheme => reading(state).theme

/** What the application already has: its theme, else the package's defaults. */
export const applicationOf = (state: BuilderState): Theme => reading(state).base

let chosen: { choices: Choices; app: Theme; base: Theme } | undefined

/** Where each setting starts: what the sidebar chose, else what the application has. */
export function baseOf(state: BuilderState): Theme {
  const app = applicationOf(state)
  if (chosen?.choices !== state.choices || chosen.app !== app) {
    const values = choiceValues(state.choices)
    const base = {
      light: { ...app.light, ...values.light },
      dark: { ...app.dark, ...values.dark },
    }
    chosen = { choices: state.choices, app, base }
  }
  return chosen.base
}

const slot = (id: string, mode: Mode): Mode => (setting(id)?.themed ? mode : "light")

export const effective = (state: BuilderState, id: string, mode: Mode): string =>
  state.values[slot(id, mode)][id] ?? baseOf(state)[slot(id, mode)][id] ?? ""

export const isChanged = (state: BuilderState, id: string, mode: Mode): boolean =>
  id in state.values[slot(id, mode)]

/** The settings changed in either mode, in the registry's order. */
export const changedIds = (state: BuilderState): string[] =>
  SETTINGS.map((s) => s.id).filter((id) => id in state.values.light || id in state.values.dark)

export function resetValue(state: BuilderState, id: string, mode: Mode): BuilderState {
  const at = slot(id, mode)
  const { [id]: _, ...rest } = state.values[at]
  return { ...state, values: { ...state.values, [at]: rest } }
}

export function setValue(state: BuilderState, id: string, mode: Mode, value: string): BuilderState {
  if (!setting(id) || !isSafeValue(value)) return state
  const at = slot(id, mode)
  const text = value.trim()
  if (text === "" || text === baseOf(state)[at][id]) return resetValue(state, id, mode)
  return { ...state, values: { ...state.values, [at]: { ...state.values[at], [id]: text } } }
}

/** The settings the application has to be told: those that differ from what it has. */
export function writtenIds(state: BuilderState): string[] {
  const app = applicationOf(state)
  return SETTINGS.map((s) => s.id).filter((id) =>
    (["light", "dark"] as const).some(
      (mode) => effective(state, id, mode) !== app[slot(id, mode)][id],
    ),
  )
}

/** The values set by hand, over another start: one the start already has is a change no more. */
const reapply = (state: BuilderState, hand: Theme): BuilderState =>
  (["light", "dark"] as const).reduce(
    (next, mode) =>
      Object.entries(hand[mode]).reduce((at, [id, value]) => setValue(at, id, mode, value), next),
    { ...state, values: INITIAL.values },
  )

/** A selector of the sidebar. What it changes is taken back from what was set by hand. */
export function choose(state: BuilderState, key: keyof Choices, value: string): BuilderState {
  const choices = readChoices({ ...state.choices, [key]: value })
  if (choices[key] !== value) return state
  const before = choiceValues(state.choices)
  const after = choiceValues(choices)
  const moved = new Set(
    (["light", "dark"] as const).flatMap((mode) =>
      [...Object.keys(before[mode]), ...Object.keys(after[mode])].filter(
        (id) => before[mode][id] !== after[mode][id],
      ),
    ),
  )
  const kept = (values: Values): Values =>
    Object.fromEntries(Object.entries(values).filter(([id]) => !moved.has(id)))
  return reapply(
    { ...state, choices },
    { light: kept(state.values.light), dark: kept(state.values.dark) },
  )
}

/** Takes the application's stylesheet as the start: a change it already has is one no more. */
export const setTheme = (state: BuilderState, css: string): BuilderState =>
  reapply({ ...state, theme: css.slice(0, THEME_LIMIT) }, state.values)

export const setProject = (state: BuilderState, patch: Partial<Project>): BuilderState => ({
  ...state,
  project: readProject({ ...state.project, ...patch }),
})

export const projectFields = (state: BuilderState) => state.data?.fields ?? DEFAULT_FIELDS

export const setData = (state: BuilderState, data: BuilderData | null): BuilderState => ({
  ...state,
  data: data && (readData(data) ?? null),
})

const START_LIMIT = 4000

export const setStart = (state: BuilderState, query: string): BuilderState => ({
  ...state,
  start: query.length > START_LIMIT ? "" : query,
})

/**
 * The start view as these fields can show it, and the params they can't. The open item and saved
 * view are how someone was reading, not where a view starts.
 */
export function startOf(state: BuilderState): { query: string; dropped: string[] } {
  const asked = new URLSearchParams(state.start)
  asked.delete("item")
  asked.delete("view")
  const { item: _, view: __, ...shown } = parseState(asked, projectFields(state))
  const kept = serializeState(shown)
  return {
    query: kept.toString(),
    dropped: [...asked.keys()].filter((key) => kept.get(key) !== asked.get(key)),
  }
}

export function canonicalLocale(locale: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(locale)[0]
  } catch {
    return undefined
  }
}

export function setLocale(state: BuilderState, locale: string): BuilderState {
  const canonical = canonicalLocale(locale)
  return canonical ? { ...state, locale: canonical } : state
}

/** The dictionary the package starts from for a locale (`createTranslator`). */
export const builtinMessages = (locale: string): Messages => (locale.startsWith("fr") ? fr : en)

export const overrides = (state: BuilderState): Overrides => state.messages[state.locale] ?? {}

export function setMessage(state: BuilderState, key: MessageKey, text: string): BuilderState {
  if (!(key in en)) return state
  const { [key]: _, ...rest } = overrides(state)
  const next: Overrides =
    text === "" || text === builtinMessages(state.locale)[key] ? rest : { ...rest, [key]: text }
  const { [state.locale]: __, ...others } = state.messages
  return {
    ...state,
    messages: Object.keys(next).length > 0 ? { ...others, [state.locale]: next } : others,
  }
}

export const serialize = (state: BuilderState): string => JSON.stringify(state)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const entries = (value: unknown): [string, unknown][] =>
  isRecord(value) ? Object.entries(value) : []

const json = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** A stored or imported state, rebuilt through the same functions as the interface uses. */
export function restore(text: string | null): BuilderState {
  const stored = json(text ?? "")
  if (!isRecord(stored) || stored.version !== STATE_VERSION) return INITIAL
  let state = setTheme(INITIAL, typeof stored.theme === "string" ? stored.theme : "")
  state = { ...state, choices: readChoices(stored.choices) }
  state = setProject(state, isRecord(stored.project) ? stored.project : {})
  state = setData(state, readData(stored.data) ?? null)
  state = setStart(state, typeof stored.start === "string" ? stored.start : "")
  for (const mode of ["light", "dark"] as const)
    for (const [id, value] of entries(isRecord(stored.values) ? stored.values[mode] : {}))
      if (typeof value === "string") state = setValue(state, id, mode, value)
  for (const [locale, messages] of entries(stored.messages)) {
    if (canonicalLocale(locale) !== locale) continue
    state = setLocale(state, locale)
    for (const [key, message] of entries(messages))
      if (typeof message === "string") state = setMessage(state, key as MessageKey, message)
  }
  state = { ...state, locale: INITIAL.locale }
  return typeof stored.locale === "string" ? setLocale(state, stored.locale) : state
}
