/** What the filter field offers to write at the caret, as GitHub Projects does. */
import { type Fields, fieldLabel, type Item, optionLabel, valueKey } from "./fields.ts"
import { quoteValue, resolveField, splitUnquoted, tokenizeQuery, unquote } from "./query.ts"

export type SuggestionKind = "field" | "operator" | "no" | "has" | "exclude" | "value"

export interface Suggestion {
  kind: SuggestionKind
  /** The field, the operator or the value it is about. */
  name: string
  /** What replaces the text between `from` and `to`. */
  insert: string
  /** Whether there is something to choose next, so the list stays open. */
  more: boolean
  /** The color of an option. */
  color?: string
  /** A second line, like the id of the item a title belongs to. */
  detail?: string
}

export interface Suggestions {
  /** The word at the caret, which a choice replaces. */
  from: number
  to: number
  options: Suggestion[]
}

export interface SuggestContext {
  fields: Fields
  items: Item[]
  /** Who `@me` is: offered for the fields that hold that name. */
  me?: string
}

const MAX_VALUES = 50
const has = (text: string, part: string): boolean => text.toLowerCase().includes(part.toLowerCase())

/** The word the caret is in or right after, or an empty one. */
function wordAt(q: string, caret: number): { from: number; to: number } {
  let start = 0
  for (const token of tokenizeQuery(q)) {
    const from = q.indexOf(token, start)
    start = from + token.length
    if (caret >= from && caret <= start) return { from, to: start }
  }
  return { from: caret, to: caret }
}

function fieldNames(typed: string, fields: Fields): string[] {
  return Object.keys(fields).filter(
    (key) => has(key, typed) || has(fieldLabel(key, fields[key]), typed),
  )
}

/** Every value the items hold for a field, in order, with the item of each. */
function held(key: string, { fields, items }: SuggestContext): Map<string, Item> {
  const found = new Map<string, Item>()
  for (const item of items) {
    const raw = item[key]
    for (const value of Array.isArray(raw) ? raw : [raw]) {
      const text = valueKey(fields[key], value)
      if (text) found.set(text, item)
    }
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })))
}

function values(key: string, ctx: SuggestContext): Omit<Suggestion, "kind" | "more" | "insert">[] {
  const def = ctx.fields[key]
  const named = (...names: string[]) => names.map((name) => ({ name }))
  if (def?.type === "boolean") return named("yes", "no")
  if (def?.type === "date") return named("@today", "@today..@today+7", ">=@today", "<@today")
  if (def?.type === "select") {
    const dated = def.options?.some((o) => o.start !== undefined)
    return [
      ...(dated ? named("@previous", "@current", "@next") : []),
      ...(def.options ?? []).map((o) => ({
        name: optionLabel(def, o.value),
        ...(o.color ? { color: o.color } : {}),
      })),
    ]
  }
  const found = held(key, ctx)
  // The first text field names the items: its values are told apart by their id.
  const title = Object.keys(ctx.fields).find((name) => ctx.fields[name]?.type === "text")
  return [
    ...(ctx.me && found.has(ctx.me) ? named("@me") : []),
    ...[...found].map(([name, item]) => ({
      name,
      ...(key === title ? { detail: `#${String(item.id)}` } : {}),
    })),
  ]
}

function options(token: string, ctx: SuggestContext): Suggestion[] {
  const { fields } = ctx
  const dash = token.startsWith("-") ? "-" : ""
  const body = token.slice(dash.length)
  const [name = "", ...rest] = splitUnquoted(body, ":")
  if (rest.length === 0) {
    const listed = fieldNames(body, fields).map(
      (key): Suggestion => ({ kind: "field", name: key, insert: `${dash}${key}:`, more: true }),
    )
    if (token !== "") return listed
    const operator = (op: string, insert: string): Suggestion => ({
      kind: "operator",
      name: op,
      insert,
      more: true,
    })
    return [...listed, operator("and", "AND "), operator("or", "OR "), operator("exclude", "-")]
  }
  const typed = rest.join(":")
  if (name === "has" || name === "no")
    return fieldNames(typed, fields).map((key) => ({
      kind: "field",
      name: key,
      insert: `${dash}${name}:${key}`,
      more: false,
    }))
  const key = resolveField(name, fields)
  if (!key) return []
  const chosen = splitUnquoted(typed, ",")
  const partial = unquote(chosen.pop() as string)
  const taken = chosen.map(unquote)
  const before = chosen.map((value) => `${value},`).join("")
  const listed = values(key, ctx)
    .filter((v) => !taken.includes(v.name) && has(v.name, partial))
    .slice(0, MAX_VALUES)
    .map(
      (v): Suggestion => ({
        ...v,
        kind: "value",
        // Comparisons are written as they are.
        insert: `${dash}${name}:${before}${/^[<>@]/.test(v.name) ? v.name : quoteValue(v.name)}`,
        more: false,
      }),
    )
  if (typed !== "" || dash) return listed
  const about = (kind: SuggestionKind, insert: string, more = false): Suggestion => ({
    kind,
    name: key,
    insert,
    more,
  })
  return [
    about("no", `no:${key}`),
    about("has", `has:${key}`),
    about("exclude", `-${name}:`, true),
    ...listed,
  ]
}

export function suggest(q: string, caret: number, ctx: SuggestContext): Suggestions {
  const { from, to } = wordAt(q, caret)
  return { from, to, options: options(q.slice(from, to), ctx) }
}
