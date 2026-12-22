/**
 * What the builder holds: only what differs from where it starts. Every change is a function from a
 * state to the next; the same text goes to the browser's storage and comes back through `restore`.
 */
import { en, fr, type MessageKey, type Messages } from "../../src/model/i18n"
import { type Mode, SETTINGS, setting } from "./registry"
import { isSafeValue } from "./values"

export const STATE_VERSION = 1

export type Values = Record<string, string>
export type Theme = Record<Mode, Values>
export type Overrides = Partial<Record<MessageKey, string>>

export interface BuilderState {
  version: typeof STATE_VERSION
  /** By setting id. A setting that isn't themed has its value under `light`. */
  values: Theme
  locale: string
  /** The changed texts of each locale, so that switching loses nothing. */
  messages: Record<string, Overrides>
}

export const INITIAL: BuilderState = {
  version: STATE_VERSION,
  values: { light: {}, dark: {} },
  locale: "en",
  messages: {},
}

const defaultsOf = (mode: Mode): Values =>
  Object.fromEntries(SETTINGS.map((s) => [s.id, s.defaults[mode]]))

export const DEFAULTS: Theme = { light: defaultsOf("light"), dark: defaultsOf("dark") }

const slot = (id: string, mode: Mode): Mode => (setting(id)?.themed ? mode : "light")

export const effective = (
  state: BuilderState,
  id: string,
  mode: Mode,
  base: Theme = DEFAULTS,
): string => state.values[slot(id, mode)][id] ?? base[slot(id, mode)][id] ?? ""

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

export function setValue(
  state: BuilderState,
  id: string,
  mode: Mode,
  value: string,
  base: Theme = DEFAULTS,
): BuilderState {
  if (!setting(id) || !isSafeValue(value)) return state
  const at = slot(id, mode)
  const text = value.trim()
  if (text === "" || text === base[at][id]) return resetValue(state, id, mode)
  return { ...state, values: { ...state.values, [at]: { ...state.values[at], [id]: text } } }
}

export const resetAll = (state: BuilderState): BuilderState => ({
  ...state,
  values: INITIAL.values,
  messages: {},
})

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
  let state = INITIAL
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
