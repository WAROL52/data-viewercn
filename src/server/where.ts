/**
 * A view's filter and sort as Prisma arguments, meaning what they mean in the browser
 * (`model/query.ts`). Pure: nothing is read.
 */
import { dateBucket, isDateBound, type SelectOption, unitOfBucket } from "../model/fields"
import {
  type Cond,
  type MatchContext,
  matchQuery,
  type Query,
  resolveField,
  resolveRelativeDate,
} from "../model/query"
import type { SortRule } from "../model/state"
import type { Column, Described } from "./columns"

export type Where = Record<string, unknown>
export type OrderBy = Record<string, unknown>

/** Everything, and nothing. */
export const ALL: Where = {}
export const NONE: Where = { id: { in: [] } }

export const and = (parts: Where[]): Where => {
  const kept = parts.filter((part) => part !== ALL)
  return kept.includes(NONE) ? NONE : kept.length < 2 ? (kept[0] ?? ALL) : { AND: kept }
}
export const or = (parts: Where[]): Where => {
  const kept = parts.filter((part) => part !== NONE)
  return kept.includes(ALL) ? ALL : kept.length < 2 ? (kept[0] ?? NONE) : { OR: kept }
}

export interface FilterOptions extends MatchContext {
  today: string
  /** For a database that needs to be told to leave the case aside, like PostgreSQL. */
  mode?: "insensitive"
}

/**
 * `%` and `_` are wildcards to `LIKE`, `\` escapes them on PostgreSQL, and Prisma escapes none;
 * `*` is a wildcard of the view's.
 */
const UNSAFE = /[%_\\]/
/** What `LIKE` matches whatever the case: SQLite leaves it aside for ASCII only. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the whole of ASCII
const ASCII = /^[\x00-\x7f]*$/
const cased = (text: string): boolean => text.toLowerCase() !== text.toUpperCase()

/**
 * Whether the database can't answer a condition as the browser does. One that leaves the case
 * aside (`mode`) only has the wildcards to worry about.
 */
export function needsExact(cond: Cond, described: Described, options: FilterOptions): boolean {
  const { fields, columns } = described
  const minds = options.mode !== "insensitive"
  if (cond.type === "text")
    // What begins with a space starts no word the way the clauses of `textWhere` say it.
    return UNSAFE.test(cond.text) || /^\s|\*/.test(cond.text) || (minds && !ASCII.test(cond.text))
  const key = resolveField(cond.field, fields)
  if (cond.op === "set" || key === undefined) return false
  // The view reads a date as it is written: `2026-03-*` is a month of days, which no database keeps.
  if (fields[key]?.type === "date")
    return cond.op === "eq" && cond.values.some((value) => value.includes("*"))
  if (fields[key]?.type !== "text") return false
  // A field that has a type has its column.
  const uuid = (columns.get(key) as Column).strict === "uuid"
  // A uuid is only equal to a whole one: the rest is compared as text, here.
  if (uuid && cond.op !== "eq") return true
  return cond.values.some((written) => {
    const value = meant(written, options)
    if (value.includes("*"))
      // A database is asked for one part only: it can't say that two of them don't overlap.
      return (
        uuid ||
        UNSAFE.test(value) ||
        value.split("*").filter(Boolean).length > 1 ||
        (minds && !ASCII.test(value))
      )
    if (cond.op !== "eq") return false
    // `=` minds the case; told not to (`ILIKE`), it reads wildcards.
    return !uuid && (minds ? cased(value) : UNSAFE.test(value))
  })
}

/**
 * A wider clause than the condition, to read fewer rows for it: `LIKE` on what starts a value,
 * when the database leaves its case aside as the browser does (`mode`, or ASCII letters).
 * Everything, when there is none.
 */
export function narrowWhere(cond: Cond, described: Described, options: FilterOptions): Where {
  const columns = searched(described, options)
  const held = (text: string, clause: "startsWith" | "contains", among: Column[]): Where => {
    // What follows a `\` would be read as escaped.
    const head = text.split(/[*\\]/)[0] as string
    const flags = options.mode ? { mode: options.mode } : {}
    return head && (options.mode || ASCII.test(head))
      ? or(among.map((column) => place(column, { [clause]: head, ...flags })))
      : ALL
  }
  if (cond.type === "text") return held(cond.text, "contains", columns)
  if (cond.op !== "eq") return ALL
  // A condition matched in memory is about a text field, which has its column.
  const column = described.columns.get(
    resolveField(cond.field, described.fields) as string,
  ) as Column
  // Nothing starts a uuid, nor a date a database keeps as one.
  if (column.strict === "uuid" || column.def.type !== "text") return ALL
  return or(
    cond.values.map((written) => {
      // Its start, and every part it holds between two stars or what `\` would escape.
      const [first = "", ...inside] = meant(written, options).split(/[*\\]/)
      // The longest part inside narrows the most.
      const [longest = ""] = inside.sort((a, b) => b.length - a.length)
      return and([held(first, "startsWith", [column]), held(longest, "contains", [column])])
    }),
  )
}

/** The columns the free text looks in: a uuid of PostgreSQL has no part to look in. */
const searched = (described: Described, { mode }: FilterOptions): Column[] =>
  [...described.columns.values()].filter(
    (c) => c.def.type === "text" && !(mode && c.strict === "uuid"),
  )

/** What a word can follow, for the free text to find the start of a word. */
const BEFORE = [" ", "-", "(", "[", "/", ".", ",", ":", '"', "'"]

/** The condition on a column, placed where the column is. */
export const place = (column: Column, clause: unknown): Where => {
  const inner = { [column.name]: clause }
  if (!column.relation) return inner
  return { [column.relation]: column.many ? { some: inner } : { is: inner } }
}

/** The rows with no value for this column. */
export function emptyWhere(column: Column): Where {
  if (column.many) return { [column.relation as string]: { none: {} } }
  const text = !column.strict && (column.def.type === "text" || column.def.type === "select")
  const blank = text ? [{ [column.name]: "" }] : []
  if (column.relation)
    return or([
      ...(column.nullable ? [{ [column.relation]: { is: null } }] : []),
      ...blank.map((clause) => ({ [column.relation as string]: { is: clause } })),
    ])
  return or([...(column.nullable ? [{ [column.name]: null }] : []), ...blank])
}

/** Not `positive`. A comparison with an empty value is neither true nor false to SQL: said apart. */
function not(column: Column | undefined, positive: Where): Where {
  if (positive === NONE) return ALL
  if (positive === ALL) return NONE
  const inverse = { NOT: positive }
  if (!column || column.many) return inverse
  return column.nullable ? or([emptyWhere(column), inverse]) : inverse
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const instant = (day: string): Date => new Date(`${day.padEnd(10, "-01")}T00:00:00Z`)

const LAST_INSTANT = Date.parse("9999-12-31T23:59:59.999Z")

type Compare = "eq" | "gt" | "gte" | "lt" | "lte"

/** `@me` is whoever reads. */
const meant = (written: string, options: FilterOptions): string =>
  written === "@me" ? (options.me ?? written) : written

/** Days compared to a day, or to the start of a month or a year as their text is. */
function onDate(column: Column, op: Compare, value: string): Where {
  if (!isDateBound(value)) return NONE
  // No day is written as a month is.
  if (op === "eq" && !DAY.test(value)) return NONE
  if (!column.datetime) return place(column, op === "eq" ? { equals: value } : { [op]: value })
  // No database keeps an instant of the year 0: all it holds come after.
  if (value.startsWith("0000")) return onUnwritten(column, op, Number.NEGATIVE_INFINITY)
  // A day holds every instant of it.
  const from = instant(value)
  if (!DAY.test(value))
    return place(column, op === "gt" || op === "gte" ? { gte: from } : { lt: from })
  // Nothing is written past the last day of the year 9999.
  const next = new Date(Math.min(from.getTime() + 86_400_000, LAST_INSTANT))
  const range = {
    eq: { gte: from, lt: next },
    gt: { gte: next },
    gte: { gte: from },
    lt: { lt: from },
    lte: { lt: next },
  }[op]
  return place(column, range)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A whole uuid, or nothing. A database that leaves the case aside writes them in lower case. */
function onUuid(column: Column, value: string, mode: FilterOptions["mode"]): Where {
  return UUID.test(value) ? place(column, { equals: mode ? value.toLowerCase() : value }) : NONE
}

/** Text as a whole, where `*` stands for anything. */
function onText(column: Column, value: string, mode: FilterOptions["mode"]): Where {
  const flags = mode ? { mode } : {}
  if (!value.includes("*")) return place(column, { equals: value, ...flags })
  const parts = value.split("*")
  // Stars alone ask for a value, any value.
  // Only a text comes here, and a text can always be empty.
  if (!parts.some(Boolean)) return { NOT: emptyWhere(column) }
  const first = parts[0] as string
  const last = parts.at(-1) as string
  return and([
    first ? place(column, { startsWith: first, ...flags }) : ALL,
    last ? place(column, { endsWith: last, ...flags }) : ALL,
    ...parts
      .slice(1, -1)
      .filter(Boolean)
      .map((part) => place(column, { contains: part, ...flags })),
  ])
}

/** What compares to a number the column can't hold: an infinite one, or one past its bounds. */
function onUnwritten(column: Column, op: Compare, number: number): Where {
  const all = number > 0 ? op === "lt" || op === "lte" : op === "gt" || op === "gte"
  if (!all) return NONE
  return column.nullable ? { NOT: emptyWhere(column) } : ALL
}

function onValue(column: Column, op: Compare, written: string, options: FilterOptions): Where {
  const type = column.def.type
  const value = meant(written, options)
  if (type === "date") {
    // `updated:5days`: nothing in the last five days.
    const age = op === "eq" ? /^(\d+)days?$/.exec(value)?.[1] : undefined
    return age
      ? onDate(column, "lte", resolveRelativeDate(`@today-${age}`, options.today))
      : onDate(column, op, resolveRelativeDate(value, options.today))
  }
  if (type === "number") {
    const number = Number(value)
    // Nothing compares with what is not a number.
    if (Number.isNaN(number)) return NONE
    // A database has no infinity to compare with.
    if (!Number.isFinite(number)) return onUnwritten(column, op, number)
    if (column.range) return onWhole(column, op, number)
    return place(column, op === "eq" ? { equals: number } : { [op]: number })
  }
  if (column.strict === "uuid" && op === "eq" && !value.includes("*"))
    return onUuid(column, value, options.mode)
  if (op === "eq") return onText(column, value, options.mode)
  return place(column, { [op]: value })
}

/**
 * A comparison as a column of whole numbers can be asked it: the whole number that keeps the same
 * rows, and nothing past its bounds.
 */
function onWhole(column: Column, op: Compare, number: number): Where {
  if (op === "eq" && !Number.isInteger(number)) return NONE
  const bound = op === "gt" || op === "lte" ? Math.floor(number) : Math.ceil(number)
  const [least, most] = column.range as readonly [number, number]
  if (bound > most || bound < least) {
    if (op === "eq") return NONE
    return onUnwritten(
      column,
      op,
      bound > most ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY,
    )
  }
  return place(column, op === "eq" ? { equals: bound } : { [op]: bound })
}

/** A choice is matched as the browser matches it, against each option of the field. */
function onChoice(column: Column, cond: Cond & { type: "field" }, options: FilterOptions): Where {
  const all =
    column.def.type === "boolean"
      ? ["true", "false"]
      : // A choice has its options: they are what makes it one.
        (column.def.options as SelectOption[]).map((o) => o.value)
  const fields = { [column.key]: column.def }
  const query = { groups: [[{ ...cond, field: column.key, negate: false }]] }
  const matched = all.filter((value) => matchQuery(query, { [column.key]: value }, fields, options))
  if (column.def.type === "boolean")
    return or(matched.map((value) => place(column, { equals: value === "true" })))
  return matched.length ? place(column, { in: matched }) : NONE
}

function fieldWhere(
  cond: Cond & { type: "field" },
  described: Described,
  options: FilterOptions,
): Where {
  const key =
    resolveField(cond.field, described.fields) ??
    (cond.field.toLowerCase() === "last-updated"
      ? resolveField("updated", described.fields)
      : undefined)
  const column = key ? described.columns.get(key) : undefined
  // A field that is not exposed holds nothing, as one that does not exist.
  if (!column) return cond.negate ? ALL : NONE
  if (cond.op === "set") {
    const empty = emptyWhere(column)
    const positive = empty === NONE ? ALL : { NOT: empty }
    return cond.negate ? empty : positive
  }
  // A list holds the condition when one of its values does, all of it: the clause is made for one
  // value, then placed around the relation.
  const { relation, ...own } = column
  const one: Column = column.many ? { ...own, many: false, nullable: false } : column
  let held: Where
  if (one.def.type === "select" || one.def.type === "boolean") held = onChoice(one, cond, options)
  else if (cond.op === "eq")
    held = or(cond.values.map((value) => onValue(one, "eq", value, options)))
  else if (cond.op === "range")
    held = and([
      onValue(one, "gte", cond.values[0] as string, options),
      onValue(one, "lte", cond.values[1] as string, options),
    ])
  else held = onValue(one, cond.op, cond.values[0] as string, options)
  const positive = column.many && held !== NONE ? { [relation as string]: { some: held } } : held
  return cond.negate ? not(column, positive) : positive
}

/** Free text: the start of a word of any exposed text field. */
function textWhere(
  cond: Cond & { type: "text" },
  described: Described,
  options: FilterOptions,
): Where {
  const flags = options.mode ? { mode: options.mode } : {}
  const columns = searched(described, options)
  const clauses = [
    { startsWith: cond.text, ...flags },
    ...BEFORE.map((before) => ({ contains: before + cond.text, ...flags })),
  ]
  const matches = columns.map((column) => ({
    column,
    // One look into a relation for all of them: a database takes only so many.
    where: column.relation
      ? {
          [column.relation]: {
            [column.many ? "some" : "is"]: {
              OR: clauses.map((clause) => ({ [column.name]: clause })),
            },
          },
        }
      : or(clauses.map((clause) => ({ [column.name]: clause }))),
  }))
  return cond.negate
    ? and(matches.map(({ column, where }) => not(column, where)))
    : or(matches.map(({ where }) => where))
}

export function queryWhere(query: Query, described: Described, options: FilterOptions): Where {
  if (query.groups.length === 0) return ALL
  return or(
    query.groups.map((group) =>
      and(
        group.map((cond) =>
          cond.type === "text"
            ? textWhere(cond, described, options)
            : fieldWhere(cond, described, options),
        ),
      ),
    ),
  )
}

/** The items holding this value of a field: `""` for none, or a bucket of dates. */
export function valueWhere(described: Described, key: string, value: string): Where {
  const column = described.columns.get(key)
  if (!column) return value === "" ? ALL : NONE
  if (value === "") return emptyWhere(column)
  const type = column.def.type
  if (type === "boolean") return place(column, { equals: value === "true" })
  if (type === "number") {
    const number = Number(value)
    if (!Number.isFinite(number)) return NONE
    return column.range ? onWhole(column, "eq", number) : place(column, { equals: number })
  }
  // A request names any value: the database refuses one its type can't hold.
  if (column.strict === "uuid") return onUuid(column, value, "insensitive")
  if (column.strict && !(column.def.options as SelectOption[]).some((o) => o.value === value))
    return NONE
  if (type !== "date") return place(column, { equals: value })
  const unit = unitOfBucket(value)
  if (unit === "day") return onDate(column, "eq", value)
  const year = value.slice(0, 4)
  if (!/^\d{4}$/.test(year)) return NONE
  // The first day of the bucket, then the first one past it.
  const days: string[] = []
  const day = new Date(`${Number(year) - 1}-12-25T00:00:00Z`)
  while (day.getUTCFullYear() <= Number(year) + 1) {
    const text = day.toISOString().slice(0, 10)
    if (dateBucket(text, unit) === value) days.push(text)
    else if (days.length) break
    day.setUTCDate(day.getUTCDate() + 1)
  }
  if (!days.length) return NONE
  return and([
    onDate(column, "gte", days[0] as string),
    onDate(column, "lte", days.at(-1) as string),
  ])
}

/** The sorts the database makes. A list can't be sorted on. */
export function orderByOf(sort: SortRule[], described: Described): OrderBy[] {
  const rules = sort.flatMap(({ field, dir }): OrderBy[] => {
    const column = described.columns.get(field)
    if (!column || column.many) return []
    if (column.relation) return [{ [column.relation]: { [column.name]: dir } }]
    // Items without a value come last, whichever way.
    return [{ [column.name]: column.nullable ? { sort: dir, nulls: "last" } : dir }]
  })
  return [...rules, { id: "asc" }]
}
