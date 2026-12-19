/** The `q` search language (decisions Q12, Q21): `field:value`, `-field:value`, `OR`, quotes, ranges. */
import {
  compareValues,
  type FieldDef,
  type Fields,
  type Item,
  optionLabel,
  valueKey,
} from "./fields.ts"

export type FieldOp = "eq" | "gt" | "gte" | "lt" | "lte" | "range" | "set"
export type Cond =
  | { type: "text"; text: string; negate: boolean }
  | { type: "field"; field: string; op: FieldOp; values: string[]; negate: boolean }
/** An OR of groups, each an AND of conditions. No groups means "match everything". */
export interface Query {
  groups: Cond[][]
}

/** Splits `q` into raw tokens on whitespace outside quotes. Quotes stay in the token. */
export function tokenizeQuery(q: string): string[] {
  const tokens: string[] = []
  let current = ""
  let quoted = false
  for (const ch of q) {
    if (ch === '"') quoted = !quoted
    if (/\s/.test(ch) && !quoted) {
      if (current) tokens.push(current)
      current = ""
    } else current += ch
  }
  if (current) tokens.push(current)
  return tokens
}

function splitUnquoted(text: string, sep: string): string[] {
  const parts: string[] = []
  let current = ""
  let quoted = false
  for (const ch of text) {
    if (ch === '"') quoted = !quoted
    if (ch === sep && !quoted) {
      parts.push(current)
      current = ""
    } else current += ch
  }
  parts.push(current)
  return parts
}

const unquote = (s: string): string => s.replaceAll('"', "")

function parseValue(name: string, raw: string, negate: boolean): Cond {
  const field = (op: FieldOp, values: string[]): Cond => ({
    type: "field",
    field: name,
    op,
    values,
    negate,
  })
  const parts = splitUnquoted(raw, ",")
  if (parts.length === 1) {
    const only = parts[0] as string
    const cmp = /^(>=|<=|>|<)(.*)$/.exec(only)
    if (cmp) {
      const op = { ">=": "gte", "<=": "lte", ">": "gt", "<": "lt" }[
        cmp[1] as ">=" | "<=" | ">" | "<"
      ]
      return field(op as FieldOp, [unquote(cmp[2] as string)])
    }
    const range = /^([^.]*)\.\.([^.]*)$/.exec(only)
    if (range) {
      const lo = unquote(range[1] as string)
      const hi = unquote(range[2] as string)
      if (lo && hi) return field("range", [lo, hi])
      if (lo) return field("gte", [lo])
      if (hi) return field("lte", [hi])
    }
  }
  return field("eq", parts.map(unquote))
}

export function parseQuery(q: string): Query {
  const groups: Cond[][] = []
  let group: Cond[] = []
  for (const raw of tokenizeQuery(q)) {
    if (raw === "OR") {
      if (group.length) groups.push(group)
      group = []
      continue
    }
    if (raw === "AND") continue
    const negate = raw.length > 1 && raw.startsWith("-")
    const body = negate ? raw.slice(1) : raw
    const colon = splitUnquoted(body, ":")
    const name = colon[0] as string
    if (colon.length < 2 || name === "" || name.includes('"')) {
      group.push({ type: "text", text: unquote(body), negate })
      continue
    }
    const value = body.slice(name.length + 1)
    if (name === "has" || name === "no") {
      group.push({
        type: "field",
        field: unquote(value),
        op: "set",
        values: [],
        negate: negate !== (name === "no"),
      })
    } else group.push(parseValue(name, value, negate))
  }
  if (group.length) groups.push(group)
  return { groups }
}

const needsQuotes = (s: string): boolean => /[\s,"]/.test(s)
const quote = (s: string): string => (needsQuotes(s) ? `"${s}"` : s)

function stringifyCond(c: Cond): string {
  const neg = c.negate ? "-" : ""
  if (c.type === "text") return neg + quote(c.text)
  const [a = "", b = ""] = c.values
  switch (c.op) {
    case "set":
      return `${c.negate ? "no" : "has"}:${c.field}`
    case "range":
      return `${neg}${c.field}:${quote(a)}..${quote(b)}`
    case "gte":
      return `${neg}${c.field}:>=${quote(a)}`
    case "lte":
      return `${neg}${c.field}:<=${quote(a)}`
    case "gt":
      return `${neg}${c.field}:>${quote(a)}`
    case "lt":
      return `${neg}${c.field}:<${quote(a)}`
    default:
      return `${neg}${c.field}:${c.values.map(quote).join(",")}`
  }
}

export function stringifyQuery(query: Query): string {
  return query.groups.map((g) => g.map(stringifyCond).join(" ")).join(" OR ")
}

export interface MatchContext {
  /** Today as `YYYY-MM-DD`, for `@today`. Defaults to the current UTC day. */
  today?: string
}

export function resolveRelativeDate(value: string, today: string): string {
  const m = /^@today(?:([+-])(\d+))?$/.exec(value)
  if (!m) return value
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + (m[1] === "-" ? -1 : 1) * Number(m[2] ?? 0))
  return d.toISOString().slice(0, 10)
}

const lower = (s: string): string => s.toLowerCase()

function equals(def: FieldDef | undefined, cell: string, wanted: string, today: string): boolean {
  if (def?.type === "text") return lower(cell).includes(lower(wanted))
  if (def?.type === "number") return Number(cell) === Number(wanted)
  if (def?.type === "date") return cell === resolveRelativeDate(wanted, today)
  if (def?.type === "select")
    return lower(cell) === lower(wanted) || lower(optionLabel(def, cell)) === lower(wanted)
  return lower(cell) === lower(wanted)
}

function order(def: FieldDef | undefined, cell: string, wanted: string, today: string): number {
  return compareValues(
    def,
    cell,
    def?.type === "date" ? resolveRelativeDate(wanted, today) : wanted,
  )
}

function matchField(
  c: Extract<Cond, { type: "field" }>,
  item: Item,
  fields: Fields,
  today: string,
): boolean {
  const def = fields[c.field]
  const cell = valueKey(def, item[c.field])
  if (c.op === "set") return cell !== ""
  if (cell === "") return false
  const [a = "", b = ""] = c.values
  switch (c.op) {
    case "gt":
      return order(def, cell, a, today) > 0
    case "gte":
      return order(def, cell, a, today) >= 0
    case "lt":
      return order(def, cell, a, today) < 0
    case "lte":
      return order(def, cell, a, today) <= 0
    case "range":
      return order(def, cell, a, today) >= 0 && order(def, cell, b, today) <= 0
    default:
      return c.values.some((v) => equals(def, cell, v, today))
  }
}

function matchText(text: string, item: Item, fields: Fields): boolean {
  const needle = lower(text)
  return Object.entries(fields).some(([key, def]) => {
    if (def.type !== "text" && def.type !== "select") return false
    const cell = valueKey(def, item[key])
    return lower(cell).includes(needle) || lower(optionLabel(def, cell)).includes(needle)
  })
}

export function matchQuery(
  query: Query,
  item: Item,
  fields: Fields,
  ctx: MatchContext = {},
): boolean {
  if (query.groups.length === 0) return true
  const today = ctx.today ?? new Date().toISOString().slice(0, 10)
  return query.groups.some((group) =>
    group.every(
      (c) =>
        (c.type === "text"
          ? matchText(c.text, item, fields)
          : matchField(c, item, fields, today)) !== c.negate,
    ),
  )
}
