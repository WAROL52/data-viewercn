/** The `q` search language (decisions Q12, Q21): `field:value`, `-field:value`, `OR`, quotes, ranges. */
import {
  compareValues,
  type FieldDef,
  type Fields,
  type Item,
  isDateBound,
  optionLabel,
  valueKey,
} from "./fields"

export type FieldOp = "eq" | "gt" | "gte" | "lt" | "lte" | "range" | "set"
export type Cond =
  | { type: "text"; text: string; negate: boolean }
  | { type: "field"; field: string; op: FieldOp; values: string[]; negate: boolean }
/** An OR of groups, each an AND of conditions. No groups means "match everything". */
export interface Query {
  groups: Cond[][]
}

const SPACE = /\s/

/**
 * Each character of `text`, saying whether it is inside quotes or is one of them. `"` opens quotes
 * anywhere; `'` only where a value starts, so that an apostrophe stays a letter.
 */
function* scan(text: string): Generator<{ ch: string; quoted: boolean; mark: boolean }> {
  let open = ""
  let previous = " "
  for (const ch of text) {
    let mark = false
    if (open) {
      mark = ch === open
      if (mark) open = ""
      yield { ch, quoted: true, mark }
    } else {
      mark = ch === '"' || (ch === "'" && /[\s:,.<>=-]/.test(previous))
      if (mark) open = ch
      yield { ch, quoted: mark, mark }
    }
    previous = ch
  }
}

/** Cuts where `cut` says so, outside quotes. Quotes stay in the pieces. */
function split(text: string, cut: (ch: string) => boolean): string[] {
  const parts: string[] = []
  let current = ""
  for (const { ch, quoted } of scan(text)) {
    if (!quoted && cut(ch)) {
      parts.push(current)
      current = ""
    } else current += ch
  }
  parts.push(current)
  return parts
}

/** Splits `q` into raw tokens on whitespace outside quotes. */
export const tokenizeQuery = (q: string): string[] =>
  split(q, (ch) => SPACE.test(ch)).filter(Boolean)

export const splitUnquoted = (text: string, sep: string): string[] =>
  split(text, (ch) => ch === sep)

export const unquote = (text: string): string =>
  [...scan(text)].map(({ ch, mark }) => (mark ? "" : ch)).join("")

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
    const range = /^(.*?)\.\.(.*)$/.exec(only)
    if (range && !/^["']/.test(only)) {
      // `*` or nothing leaves that end open.
      const [lo = "", hi = ""] = range.slice(1).map((v) => (v === "*" ? "" : unquote(v)))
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
    // A dash alone is an exclusion still being typed.
    if (raw === "AND" || raw === "-") continue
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

const needsQuotes = (s: string): boolean => /^'|[\s,"]/.test(s)
/** A value as it is written in `q`. */
export const quoteValue = (s: string): string => (needsQuotes(s) ? `"${s}"` : s)

function stringifyCond(c: Cond): string {
  const neg = c.negate ? "-" : ""
  if (c.type === "text") return neg + quoteValue(c.text)
  const [a = "", b = ""] = c.values
  switch (c.op) {
    case "set":
      return `${c.negate ? "no" : "has"}:${c.field}`
    case "range":
      return `${neg}${c.field}:${quoteValue(a)}..${quoteValue(b)}`
    case "gte":
      return `${neg}${c.field}:>=${quoteValue(a)}`
    case "lte":
      return `${neg}${c.field}:<=${quoteValue(a)}`
    case "gt":
      return `${neg}${c.field}:>${quoteValue(a)}`
    case "lt":
      return `${neg}${c.field}:<${quoteValue(a)}`
    default:
      return `${neg}${c.field}:${c.values.map(quoteValue).join(",")}`
  }
}

export function stringifyQuery(query: Query): string {
  return query.groups.map((g) => g.map(stringifyCond).join(" ")).join(" OR ")
}

export interface MatchContext {
  /** Today as `YYYY-MM-DD`, for `@today`. Defaults to the current UTC day. */
  today?: string
  /** Who `@me` is. */
  me?: string
}
type Context = Required<Pick<MatchContext, "today">> & MatchContext

/** `@today`, `@today-7`, `@today+2w`: days by default, or weeks, months and years. */
export function resolveRelativeDate(value: string, today: string): string {
  const m = /^@today(?:([+-])(\d+)([dwmy])?)?$/.exec(value)
  if (!m) return value
  const d = new Date(`${today}T00:00:00Z`)
  const n = (m[1] === "-" ? -1 : 1) * Number(m[2] ?? 0)
  if (m[3] === "m") d.setUTCMonth(d.getUTCMonth() + n)
  else if (m[3] === "y") d.setUTCFullYear(d.getUTCFullYear() + n)
  else d.setUTCDate(d.getUTCDate() + n * (m[3] === "w" ? 7 : 1))
  // Past the years a day can be written with, it is left as it was: no day matches it.
  const year = d.getUTCFullYear()
  return year >= 0 && year <= 9999 ? d.toISOString().slice(0, 10) : value
}

const lower = (s: string): string => s.toLowerCase()
const slug = (s: string): string => lower(s).replaceAll(" ", "-")

/** The key of the field `name` means: its key, or its label written with dashes, in any case. */
export function resolveField(name: string, fields: Fields): string | undefined {
  // Only what was declared: an object also answers to `constructor` and `__proto__`.
  if (Object.hasOwn(fields, name)) return name
  const wanted = lower(name)
  return Object.entries(fields).find(
    ([key, def]) => lower(key) === wanted || slug(def.label ?? key) === wanted,
  )?.[0]
}

/**
 * `*` is matched here rather than by a regular expression: one that backtracks takes seconds on a
 * repetitive text, and a server runs it on what a browser wrote.
 */
const folded = (s: string): string => s.toLowerCase().replaceAll("ς", "σ")

/** The whole of `text`, where `*` in `pattern` stands for anything. */
function like(text: string, pattern: string): boolean {
  const whole = folded(text)
  const [first = "", ...rest] = folded(pattern).split("*")
  if (rest.length === 0) return whole === first
  const last = rest.pop() as string
  if (!whole.startsWith(first)) return false
  // Each part as early as it comes: what follows then has the most room.
  let at = first.length
  for (const part of rest) {
    const found = whole.indexOf(part, at)
    if (found < 0) return false
    at = found + part.length
  }
  return whole.length - last.length >= at && whole.endsWith(last)
}

/** `@current`, `@next+2`: the option of an iteration field, counted from the one holding today. */
function iteration(def: FieldDef, value: string, today: string): string | undefined {
  const m = /^@(previous|current|next)(?:([+-])(\d+))?$/.exec(value)
  if (!m) return undefined
  const options = def.options ?? []
  const now = options.findIndex(
    (o) => o.start !== undefined && o.start <= today && today <= (o.end ?? o.start),
  )
  const step = { previous: -1, current: 0, next: 1 }[m[1] as "previous" | "current" | "next"]
  const extra = (m[2] === "-" ? -1 : 1) * Number(m[3] ?? 0)
  return now < 0 ? "" : (options[now + step + extra]?.value ?? "")
}

/** What a written value stands for: keywords resolved, and an option's label read as its value. */
function meaning(def: FieldDef | undefined, wanted: string, ctx: Context): string {
  if (wanted === "@me") return ctx.me ?? wanted
  if (def?.type === "date") return resolveRelativeDate(wanted, ctx.today)
  if (def?.type === "boolean") {
    const word = lower(wanted)
    return word === "yes" ? "true" : word === "no" ? "false" : wanted
  }
  if (def?.type === "select")
    return (
      iteration(def, wanted, ctx.today) ??
      def.options?.find((o) => lower(o.label ?? o.value) === lower(wanted))?.value ??
      wanted
    )
  return wanted
}

function equals(def: FieldDef | undefined, cell: string, wanted: string, ctx: Context): boolean {
  // `updated:5days`: nothing in the last five days.
  const age = def?.type === "date" ? /^(\d+)days?$/.exec(wanted)?.[1] : undefined
  if (age) return cell <= resolveRelativeDate(`@today-${age}`, ctx.today)
  const value = meaning(def, wanted, ctx)
  if (def?.type === "number") return Number(cell) === Number(value)
  return like(cell, value) || like(optionLabel(def, cell), value)
}

/** `NaN`, which is neither before nor after, for what bounds no date. */
function order(def: FieldDef | undefined, cell: string, wanted: string, ctx: Context): number {
  const bound = meaning(def, wanted, ctx)
  return def?.type === "date" && !isDateBound(bound) ? Number.NaN : compareValues(def, cell, bound)
}

function compare(
  c: Extract<Cond, { type: "field" }>,
  def: FieldDef | undefined,
  cell: string,
  ctx: Context,
): boolean {
  const [a = "", b = ""] = c.values
  const between = (lo: string, hi: string): boolean =>
    order(def, cell, lo, ctx) >= 0 && order(def, cell, hi, ctx) <= 0
  switch (c.op) {
    case "gt":
      return order(def, cell, a, ctx) > 0
    case "gte":
      return order(def, cell, a, ctx) >= 0
    case "lt":
      return order(def, cell, a, ctx) < 0
    case "lte":
      return order(def, cell, a, ctx) <= 0
    case "range":
      return between(a, b)
    default:
      return c.values.some((v) => {
        // A quoted range of iterations: "Iteration 1..Iteration 4".
        const [lo, hi] = v.split("..")
        return def?.type === "select" && hi ? between(lo as string, hi) : equals(def, cell, v, ctx)
      })
  }
}

/** The values of a field in an item: several for a list, none when it is empty. */
function cells(def: FieldDef | undefined, value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).map((v) => valueKey(def, v)).filter(Boolean)
}

function matchField(
  c: Extract<Cond, { type: "field" }>,
  item: Item,
  fields: Fields,
  ctx: Context,
): boolean {
  // `last-updated:` is another name of an `updated` field.
  const key =
    resolveField(c.field, fields) ??
    (lower(c.field) === "last-updated" ? resolveField("updated", fields) : undefined)
  const def = key ? fields[key] : undefined
  const name = key ?? c.field
  const values = cells(def, Object.hasOwn(item, name) ? item[name] : undefined)
  if (c.op === "set") return values.length > 0
  return values.some((cell) => compare(c, def, cell, ctx))
}

const IN_A_WORD = /[\p{L}\p{N}]$/u

/**
 * Whether `parts` are found in `text`, the first one starting a word, with no space in what lies
 * between two of them. Every place a part can end is followed at once, so nothing is tried twice.
 */
function startsAWord(text: string, [first = "", ...rest]: string[]): boolean {
  let ends = new Set<number>()
  for (let at = 0; at <= text.length; at++)
    if (!IN_A_WORD.test(text.slice(Math.max(0, at - 2), at)) && text.startsWith(first, at))
      ends.add(at + first.length)
  for (const part of rest) {
    const next = new Set<number>()
    let open = false
    for (let at = 0; at <= text.length; at++) {
      open ||= ends.has(at)
      if (open && text.startsWith(part, at)) next.add(at + part.length)
      if (/\s/.test(text.charAt(at))) open = false
    }
    ends = next
  }
  return ends.size > 0
}

/** General text: the start of a word of a title or of any other text field. */
function matchText(text: string, item: Item, fields: Fields): boolean {
  // Stars side by side, or at the end, ask for nothing more.
  const [first = "", ...rest] = folded(text).split("*")
  const parts = [first, ...rest.filter(Boolean)]
  // A list is looked into value by value: what joins them on screen is in none.
  return Object.entries(fields).some(
    ([key, def]) =>
      def.type === "text" && cells(def, item[key]).some((cell) => startsAWord(folded(cell), parts)),
  )
}

export function matchQuery(
  query: Query,
  item: Item,
  fields: Fields,
  ctx: MatchContext = {},
): boolean {
  if (query.groups.length === 0) return true
  const context = { ...ctx, today: ctx.today ?? new Date().toISOString().slice(0, 10) }
  return query.groups.some((group) =>
    group.every(
      (c) =>
        (c.type === "text"
          ? matchText(c.text, item, fields)
          : matchField(c, item, fields, context)) !== c.negate,
    ),
  )
}

/** Adds the filter `field:value` to `q`, or takes it out when it is there. */
export function toggleFilter(q: string, field: string, value: string): string {
  const token = `${field}:${quoteValue(value)}`
  const tokens = tokenizeQuery(q)
  return (tokens.includes(token) ? tokens.filter((t) => t !== token) : [...tokens, token]).join(" ")
}

/** The values of a qualifier that lists them: not an exclusion nor a comparison. */
function listed(token: string, field: string): string[] | undefined {
  const [cond] = parseQuery(token).groups[0] ?? []
  return cond?.type === "field" && cond.field === field && cond.op === "eq" && !cond.negate
    ? cond.values
    : undefined
}

/** The values `q` keeps a field to, as its "Filter by values" shows them. */
export const filterValues = (q: string, field: string): string[] =>
  tokenizeQuery(q).flatMap((token) => listed(token, field) ?? [])

/** Keeps a field to these values in `q`, or to any with none. */
export function setFilterValues(q: string, field: string, values: string[]): string {
  const rest = tokenizeQuery(q).filter((token) => !listed(token, field))
  if (values.length) rest.push(`${field}:${values.map(quoteValue).join(",")}`)
  return rest.join(" ")
}
