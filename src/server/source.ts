/**
 * The data source of a view over a Prisma model (docs/prisma-adapter-design.md): a page of the
 * items and the numbers of the whole set. Prisma is not imported: the model is given.
 */
import { z } from "zod"
import { buildChartModel } from "../model/chart"
import {
  aggregate,
  orderedKeys,
  type ServerGroup,
  sortItems,
  type ViewResponse,
} from "../model/engine"
import { type FieldDef, type Item, type SelectOption, titleField, valueKey } from "../model/fields"
import { matchQuery, parseQuery, type Query } from "../model/query"
import { summarizeRoadmap } from "../model/roadmap"
import { AGG_OPS, type Aggregate, type SortRule } from "../model/state"
import { chartFields, chartSchema, localeSchema } from "./chart"
import { BIG, type Column, type ColumnMap, type Described, describe, INT } from "./columns"
import {
  ALL,
  and,
  emptyWhere,
  type FilterOptions,
  NONE,
  narrowWhere,
  needsExact,
  type OrderBy,
  or,
  orderByOf,
  place,
  queryWhere,
  valueWhere,
  type Where,
} from "./where"

/** A Prisma model, as `prisma.issue`: what the source reads with. */
export interface PrismaModel {
  /** What Prisma says of the columns of the model: which are enums of the database. */
  fields?: object
  // biome-ignore lint/suspicious/noExplicitAny: the arguments of every model differ
  findMany(args: any): PromiseLike<unknown[]>
  // biome-ignore lint/suspicious/noExplicitAny: the arguments of every model differ
  count(args: any): PromiseLike<number>
  /** With these two, the database counts and adds up; without, the rows are read to do it. */
  // biome-ignore lint/suspicious/noExplicitAny: the arguments of every model differ
  aggregate?(args: any): PromiseLike<unknown>
  // biome-ignore lint/suspicious/noExplicitAny: the arguments of every model differ
  groupBy?(args: any): PromiseLike<unknown[]>
}

export interface PrismaSourceOptions<Context> {
  model: PrismaModel
  /** What may leave: a field it doesn't name is not read, filtered or sorted on. */
  schema: z.ZodObject
  /**
   * The rows this reader may see, added to everything the source reads. To show all of them, say
   * so: `() => ({})`.
   */
  scope: (context: Context) => Where | Promise<Where>
  columns?: ColumnMap
  /**
   * The fields read through a relation that are enums of the database: those of the model itself
   * are found by themselves.
   */
  enums?: string[]
  /** What a schema can't say of a field: its label, the colors of its options. */
  fields?: Record<string, Partial<FieldDef>>
  /** Who `@me` is in a filter. */
  me?: (context: Context) => string | undefined
  /** The day `@today` is, `YYYY-MM-DD`; the server's by default. */
  today?: () => string
  /** `"insensitive"` on PostgreSQL. SQLite leaves the case of ASCII letters aside by itself. */
  mode?: "insensitive"
  /** The most items a page holds. */
  maxLimit?: number
  /** The most groups or board columns: each one is counted by itself. */
  maxGroups?: number
}

/** A request that is not one, from a browser that can send anything. */
export class RequestError extends Error {}

const LIMIT = 50
/** How many runs of rows a page can be cut in, for the orders a database can't make. */
const SEGMENTS = 200
/** How many conditions and values a filter holds: each one is work, and a parameter of a query. */
const TERMS = 100
/** Past this many, a database can't take them all in one query: they are matched here. */
const SQL_TERMS = 10
/** How many ids one query is given: SQLite takes 998 values. */
const IDS = 900
/** Items matched here, few enough to be named to the database, beside the rest of a query. */
const NAMED = 400
const GROUPS = 200

/** A text of a request. No database keeps a NUL character. */
const written = (max: number) =>
  z
    .string()
    .max(max)
    .refine((text) => !text.includes("\u0000"), "holds a NUL character")

const requestSchema = z.object({
  q: written(2000).default(""),
  sort: z
    .array(z.object({ field: z.string(), dir: z.enum(["asc", "desc"]) }))
    .max(10)
    .default([]),
  group: z.string().optional(),
  slice: z.object({ field: z.string(), value: written(500) }).optional(),
  sliceBy: z.string().optional(),
  aggregate: z
    .object({ op: z.enum(AGG_OPS), field: z.string().optional() })
    .default({ op: "count" }),
  cursor: written(2000).optional(),
  limit: z.number().int().min(0).optional(),
  only: z.object({ field: z.string(), value: written(500) }).optional(),
  columnsBy: z.string().optional(),
  itemsOnly: z.boolean().optional(),
  chart: chartSchema.optional(),
  locale: localeSchema.optional(),
  within: z
    .object({
      q: written(2000).default(""),
      slice: z.object({ field: z.string(), value: written(500) }).optional(),
    })
    .optional(),
  roadmap: z
    .object({
      start: z.string().optional(),
      end: z.string().optional(),
      markers: z.array(z.string()).max(10),
    })
    .optional(),
})

/** Where a page starts: in which segment, how far in it, and the item before it. */
const tokenSchema = z.object({
  s: z.number().int().min(0).max(SEGMENTS),
  n: z.number().int().min(0).max(1_000_000_000),
  a: z.union([written(500), z.number()]).optional(),
})
type Token = z.infer<typeof tokenSchema>

const encode = (token: Token): string => btoa(encodeURIComponent(JSON.stringify(token)))
function decode(
  cursor: string | undefined,
  id: "number" | "string",
  range: readonly [number, number] | null,
): Token {
  if (cursor === undefined) return { s: 0, n: 0 }
  try {
    const token = tokenSchema.parse(JSON.parse(decodeURIComponent(atob(cursor))))
    const fits = (a: unknown): boolean =>
      typeof a === id &&
      (!range || (Number.isInteger(a) && (a as number) >= range[0] && (a as number) <= range[1]))
    if (token.a === undefined || fits(token.a)) return token
  } catch {}
  throw new RequestError("data-viewercn: the cursor is not one this source gave")
}

type Row = Record<string, unknown>

const isChoice = (column: Column): boolean =>
  !column.many && (column.def.type === "select" || column.def.type === "boolean")

const optionsOf = (column: Column): string[] =>
  column.def.type === "boolean"
    ? ["false", "true"]
    : // A choice has its options: they are what makes it one.
      (column.def.options as SelectOption[]).map((o) => o.value)

/** Rows whose value is none of the options of the field, and not empty. */
const otherWhere = (described: Described, column: Column): Where =>
  column.def.type === "boolean"
    ? NONE
    : and(
        [...optionsOf(column), ""].map((value) => ({
          NOT: valueWhere(described, column.key, value),
        })),
      )

/** What a request given up no longer does: ask the database anything. */
function until(model: PrismaModel, signal: AbortSignal): PrismaModel {
  const ask =
    <Arguments extends unknown[], Answer>(run: (...args: Arguments) => Answer) =>
    (...args: Arguments): Answer => {
      signal.throwIfAborted()
      return run(...args)
    }
  const { aggregate, groupBy } = model
  return {
    findMany: ask((args) => model.findMany(args)),
    count: ask((args) => model.count(args)),
    ...(aggregate ? { aggregate: ask((args) => aggregate.call(model, args)) } : {}),
    ...(groupBy ? { groupBy: ask((args) => groupBy.call(model, args)) } : {}),
  }
}

export function createPrismaSource<Context = void>(options: PrismaSourceOptions<Context>) {
  const { model, schema, scope } = options
  const described = describe(schema, options.columns, options.fields)
  const { fields, columns } = described
  const native = (model.fields ?? {}) as Record<
    string,
    { isEnum?: boolean; typeName?: string } | undefined
  >
  for (const column of columns.values()) {
    const read = column.relation ? undefined : native[column.name]
    if (read?.isEnum || options.enums?.includes(column.key)) column.strict = "enum"
    if (read?.typeName === "Int") column.range = INT
    if (read?.typeName === "BigInt") column.range = BIG
    if (read?.typeName === "Json")
      throw new Error(
        `data-viewercn: field "${column.key}" is a JSON column, which can't be filtered or sorted: expose a column of its own`,
      )
    if (column.strict === "enum" && column.def.type !== "select")
      throw new Error(
        `data-viewercn: field "${column.key}" is an enum of the database: declare it with z.enum`,
      )
  }
  /** What a cursor may name as an id: a column of whole numbers takes no other. */
  const range = native.id?.typeName === "Int" ? INT : native.id?.typeName === "BigInt" ? BIG : null
  // A page is one run at most: one row more is read to know whether another follows.
  const maxLimit = Math.min(options.maxLimit ?? 200, IDS - 1)
  const maxGroups = options.maxGroups ?? GROUPS

  /** What to read of a row to know these fields. */
  function select(wanted: Column[]): Row {
    const read: Row = { id: true }
    for (const column of wanted) {
      if (!column.relation) {
        read[column.name] = true
        continue
      }
      const relation = (read[column.relation] ?? { select: {} }) as { select: Row; orderBy?: Row }
      // A list has no order of its own: sorted, the same values are always written alike.
      if (column.many) relation.orderBy = { [column.name]: "asc" }
      relation.select[column.name] = true
      read[column.relation] = relation
    }
    return read
  }

  /** A value as a schema reads it: a Decimal or a BigInt of the database is a number. */
  function plain(value: unknown): unknown {
    if (typeof value === "bigint") return Number(value)
    const toNumber = (value as { toNumber?: unknown } | null)?.toNumber
    return typeof toNumber === "function" ? toNumber.call(value) : value
  }

  /** A row as an item, its values as the database holds them. */
  function raw(row: Row, wanted: Column[]): Item {
    const item: Item = { id: plain(row.id) }
    for (const column of wanted) {
      const holder = column.relation ? row[column.relation] : row
      item[column.key] = column.many
        ? (holder as Row[]).map((one) => plain(one[column.name]))
        : (plain((holder as Row | null)?.[column.name]) ?? null)
    }
    return item
  }

  /** An item the schema accepts; a source that doesn't match its database says what to change. */
  function parseRow(item: Item): Item {
    const read = schema.safeParse(item)
    if (read.success) return read.data as Item
    const problems = read.error.issues.map((issue) => {
      const field = issue.path.join(".")
      const hint = /received Date/.test(issue.message)
        ? ": a DateTime column is declared z.date(), and z.iso.date() is for a date written as text"
        : ""
      return `field "${field}" (${issue.message})${hint}`
    })
    throw new Error(`data-viewercn: a row does not match the schema, ${problems.join("; ")}`)
  }

  /** Dates as the view writes them. */
  function shown(item: Item): Item {
    for (const [key, value] of Object.entries(item))
      if (value instanceof Date) item[key] = value.toISOString().slice(0, 10)
    return item
  }

  /**
   * Every row of a clause, by id, a run at a time: the rows of a relation are asked for with the
   * ids of those read, and SQLite takes 998 values in a query. What is done with a run is all that
   * is kept of it.
   */
  async function scan(
    db: PrismaModel,
    where: Where,
    wanted: Column[],
    each: (items: Item[]) => void,
  ): Promise<void> {
    if (where === NONE) return
    let last: unknown
    do {
      const run = (await db.findMany({
        where: last === undefined ? where : and([where, { id: { gt: last } }]),
        select: select(wanted),
        orderBy: [{ id: "asc" }],
        take: IDS,
      })) as Row[]
      each(run.map((row) => shown(raw(row, wanted))))
      last = run.length < IDS ? undefined : run.at(-1)?.id
    } while (last !== undefined)
  }

  async function read(db: PrismaModel, where: Where, wanted: Column[]): Promise<Item[]> {
    const items: Item[] = []
    await scan(db, where, wanted, (run) => items.push(...run))
    return items
  }

  /**
   * The rows a request reads from: those of a clause, and among them those matched here. They are
   * not given back to the database as a list of ids: SQLite takes 998 values in a query.
   */
  function reader(db: PrismaModel, kept: Set<unknown> | undefined) {
    const among = (items: Item[]): Item[] =>
      kept ? items.filter((item) => kept.has(item.id)) : items
    const held = async (where: Where, wanted: Column[]): Promise<Item[]> =>
      among(await read(db, where, wanted))
    const count = async (where: Where): Promise<number> => {
      if (where === NONE) return 0
      return kept ? (await held(where, [])).length : await db.count({ where })
    }
    const each = (where: Where, wanted: Column[], done: (items: Item[]) => void): Promise<void> =>
      scan(db, where, wanted, (items) => done(among(items)))
    return { db, kept, read: held, each, count }
  }
  type Reader = ReturnType<typeof reader>

  /**
   * The conditions of a filter the database can't say, and a filter too long for it, are matched
   * as the browser matches them: the rows are read here. Where each group of the filter is
   * narrowed, `LIKE` leaves some of them in the database. A few narrowings are enough, and all a
   * database takes: each one through a relation is a join, and SQLite joins 64 tables at most.
   */
  function narrowed(query: Query, filter: FilterOptions): Where {
    // Fewer rows are read for one group only if they are for all of them.
    if (query.groups.length > SQL_TERMS) return ALL
    let left = SQL_TERMS
    return or(
      query.groups.map((group) =>
        and(
          group.map((cond) => {
            const size = cond.type === "field" ? cond.values.length : 1
            if (cond.negate || size > left || !needsExact(cond, described, filter)) return ALL
            const clause = narrowWhere(cond, described, filter)
            if (clause !== ALL) left -= size
            return clause
          }),
        ),
      ),
    )
  }

  /** Whether rows hold a text left empty, which a database puts before the others. */
  const blank = async (data: Reader, where: Where, column: Column): Promise<boolean> =>
    !column.strict &&
    (column.def.type === "text" || (column.def.type === "date" && !column.datetime)) &&
    (await data.count(and([where, place(column, { equals: "" })]))) > 0

  /**
   * The runs of rows to read one after the other, for what a database orders otherwise than the
   * view: choices in the order of their options, and the items with no related value last.
   * Nothing when runs can't make the order: it is then made here.
   */
  async function segmentsOf(
    data: Reader,
    where: Where,
    rules: SortRule[],
  ): Promise<Where[] | undefined> {
    let segments: Where[] = [ALL]
    // Once the database orders a column, no run can be cut: it would come before that column.
    let ordered = false
    for (const [index, { field, dir }] of rules.entries()) {
      const column = columns.get(field) as Column
      let parts: Where[] = []
      if (isChoice(column)) {
        if (ordered) return undefined
        const known = [
          ...optionsOf(column).map((value) => valueWhere(described, field, value)),
          otherWhere(described, column),
        ]
        parts = [...(dir === "desc" ? known.reverse() : known), emptyWhere(column)]
      } else {
        // A database orders times within a day: the view goes on with what follows.
        if (column.datetime && index < rules.length - 1) return undefined
        if (await blank(data, where, column)) return undefined
        if (column.relation && column.nullable) {
          if (ordered) return undefined
          const empty = emptyWhere(column)
          parts = [{ NOT: empty }, empty]
        }
        ordered = true
      }
      if (parts.length === 0) continue
      if (segments.length * parts.length > SEGMENTS) return undefined
      segments = segments.flatMap((segment) => parts.map((part) => and([segment, part])))
    }
    return segments.filter((segment) => segment !== NONE)
  }

  /**
   * A page of an order a database can't make: what is sorted on is read of every row, and ordered
   * as the browser does.
   */
  async function sortedPage(
    data: Reader,
    where: Where,
    rules: SortRule[],
    start: Token,
    limit: number,
  ): Promise<{ rows: Row[]; next?: Token }> {
    const sorted = rules.map((rule) => columns.get(rule.field) as Column)
    const ids = sortItems(await data.read(where, sorted), fields, rules).map((item) => item.id)
    // After the item the page follows; where it was, when it has left the filter.
    const at = start.a === undefined ? -1 : ids.indexOf(start.a)
    const from = at >= 0 ? at + 1 : start.a === undefined ? start.n : Math.max(start.n - 1, 0)
    const wanted = ids.slice(from, from + limit)
    const found = (await data.db.findMany({
      where: and([where, { id: { in: wanted } }]),
      select: select([...columns.values()]),
    })) as Row[]
    const byId = new Map(found.map((row) => [plain(row.id), row]))
    // A row may be gone since the ids were read: the page then holds one less.
    const rows = wanted.flatMap<Row>((id) => byId.get(id) ?? [])
    const to = from + wanted.length
    return to < ids.length
      ? { rows, next: { s: 0, n: to, a: wanted.at(-1) as string | number } }
      : { rows }
  }

  async function page(
    data: Reader,
    where: Where,
    segments: Where[],
    orderBy: OrderBy[],
    start: Token,
    limit: number,
  ): Promise<{ rows: Row[]; next?: Token }> {
    // Prisma's cursor loses rows when the order goes through a relation, and reads every row that
    // follows, without a `LIMIT`, when a sorted column can be empty.
    const cursorable = orderBy.every((rule) =>
      Object.keys(rule).every(
        (key) => key === "id" || [...columns.values()].some((c) => c.name === key && !c.nullable),
      ),
    )
    const wanted = select([...columns.values()])
    const rows: Row[] = []
    let { s, n, a } = start
    for (; s < segments.length; s++, n = 0, a = undefined) {
      const within = and([where, segments[s] as Where])
      if (within === NONE) continue
      const need = limit - rows.length
      let from: Row = n ? { skip: n } : {}
      if (n && a !== undefined) {
        // The item the page follows may have left the filter: one row less comes before.
        if (!(await data.count(and([within, { id: a }])))) from = { skip: n - 1 }
        else if (cursorable) from = { cursor: { id: a }, skip: 1 }
      }
      const read = (await data.db.findMany({
        where: within,
        select: wanted,
        orderBy,
        take: need + 1,
        ...from,
      })) as Row[]
      if (read.length > need) {
        rows.push(...read.slice(0, need))
        const last = need ? (plain(read[need - 1]?.id) as string | number) : a
        return { rows, next: { s, n: n + need, ...(last === undefined ? {} : { a: last }) } }
      }
      rows.push(...read)
    }
    return { rows }
  }

  const tooMany = (column: Column): RequestError =>
    new RequestError(
      `data-viewercn: "${column.key}" makes more than ${maxGroups} groups: filter first, or group by another field`,
    )

  /** How many rows hold each value of a field, and no more values than an answer carries. */
  async function tally(data: Reader, where: Where, column: Column): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    const add = (value: string, more: number): void => {
      if (!more) return
      counts.set(value, (counts.get(value) ?? 0) + more)
      if (counts.size > maxGroups) throw tooMany(column)
    }
    const readInto = (within: Where): Promise<void> =>
      data.each(within, [column], (items) => {
        for (const item of items) {
          const value = item[column.key]
          for (const one of column.many ? (value as unknown[]) : [value])
            add(valueKey(column.def, one), 1)
          if (column.many && (value as unknown[]).length === 0) add("", 1)
        }
      })
    if (isChoice(column) && !data.kept) {
      for (const value of [...optionsOf(column), ""])
        add(value, await data.count(and([where, valueWhere(described, column.key, value)])))
      await readInto(and([where, otherWhere(described, column)]))
      return counts
    }
    // The database counts the values of a column of the model. It can't go through a relation, nor
    // by day where it keeps the time; and counting each option would read matched rows again.
    if (data.db.groupBy && !data.kept && !column.relation && !column.datetime && where !== NONE) {
      // Empty values are two at most (null and ""): two more rows say there are too many.
      const take = maxGroups + 2
      const rows = (await data.db.groupBy({
        by: [column.name],
        where,
        _count: { _all: true },
        orderBy: { [column.name]: "asc" },
        take,
      })) as (Row & { _count: { _all: number } })[]
      if (rows.length === take) throw tooMany(column)
      for (const row of rows) add(valueKey(column.def, plain(row[column.name])), row._count._all)
      return counts
    }
    await readInto(where)
    return counts
  }

  /** A sum, an average or a bound over every row of a clause: the database's, when it can. */
  async function figure(
    data: Reader,
    where: Where,
    column: Column,
    wanted: Aggregate,
  ): Promise<number | string | null> {
    // The items, not the values of the field.
    if (wanted.op === "count") return data.count(where)
    const { type } = column.def
    const known =
      type === "number" || (column.datetime && (wanted.op === "min" || wanted.op === "max"))
    if (data.db.aggregate && !data.kept && !column.relation && known && where !== NONE) {
      const key = `_${wanted.op}`
      const answer = (await data.db.aggregate({ where, [key]: { [column.name]: true } })) as Row
      const value = (answer[key] as Row)[column.name]
      return value instanceof Date
        ? value.toISOString().slice(0, 10)
        : ((plain(value) as number | null) ?? null)
    }
    return aggregate(await data.read(where, [column]), wanted, fields)
  }

  async function groupsOf(
    data: Reader,
    where: Where,
    column: Column,
    wanted: Aggregate,
    { spreads }: { spreads: boolean },
  ): Promise<ServerGroup[]> {
    const counts = await tally(data, where, column)
    // The items of a group also spread over the first other choice, as its heading shows.
    const other = spreads
      ? Object.keys(fields).find((k) => k !== column.key && fields[k]?.type === "select")
      : undefined
    const spread = other === undefined ? undefined : columns.get(other)
    const summed = wanted.op === "count" ? undefined : columns.get(wanted.field as string)
    const groups: ServerGroup[] = []
    for (const key of orderedKeys(fields, column.key, counts.keys())) {
      const within = and([where, valueWhere(described, column.key, key)])
      const amount = counts.get(key) as number
      const shares = spread ? await tally(data, within, spread) : undefined
      groups.push({
        key,
        count: amount,
        aggregate: summed ? await figure(data, within, summed, wanted) : amount,
        ...(spread && shares
          ? {
              spread: {
                field: spread.key,
                counts: orderedKeys(fields, spread.key, shares.keys()).map((value) => ({
                  value,
                  count: shares.get(value) as number,
                })),
              },
            }
          : {}),
      })
    }
    return groups
  }

  /**
   * `request` is what the browser sent: a `ViewRequest`, which is checked here. A `signal`, that of
   * the HTTP request, stops the reading once nobody waits for the answer.
   */
  async function query(
    request: unknown,
    context: Context,
    { signal }: { signal?: AbortSignal } = {},
  ): Promise<ViewResponse> {
    signal?.throwIfAborted()
    const db = signal ? until(model, signal) : model
    const parsed = requestSchema.safeParse(request)
    if (!parsed.success) throw new RequestError(`data-viewercn: ${z.prettifyError(parsed.error)}`)
    const asked = parsed.data
    const filter: FilterOptions = {
      today: options.today?.() ?? new Date().toISOString().slice(0, 10),
      ...(options.me?.(context) === undefined ? {} : { me: options.me?.(context) as string }),
      ...(options.mode ? { mode: options.mode } : {}),
    }
    const within = await scope(context)
    const allowed = Object.keys(within).length ? within : ALL
    // Parsed here: what the browser says its filter means is not to be trusted.
    const holding = (wanted: typeof asked.slice): Where =>
      wanted ? valueWhere(described, wanted.field, wanted.value) : ALL
    // The ids matched here, when the database can't answer a filter; what was read for it.
    let kept: Set<unknown> | undefined
    const reads = new Map<string, Item[]>()
    const matching = async (q: string): Promise<Where> => {
      const parsedQuery = parseQuery(q)
      const conds = parsedQuery.groups.flat()
      const terms = conds.reduce(
        (sum, cond) => sum + (cond.type === "field" ? Math.max(cond.values.length, 1) : 1),
        0,
      )
      if (terms > TERMS)
        throw new RequestError(`data-viewercn: a filter holds at most ${TERMS} terms`)
      if (terms <= SQL_TERMS && !conds.some((cond) => needsExact(cond, described, filter)))
        return queryWhere(parsedQuery, described, filter)
      const where = and([allowed, narrowed(parsedQuery, filter)])
      const key = JSON.stringify(where)
      const items = reads.get(key) ?? (await read(db, where, [...columns.values()]))
      reads.set(key, items)
      const found = items.filter((item) => matchQuery(parsedQuery, item, fields, filter))
      // A few are named to the database, which then counts, orders and adds up by itself.
      if (found.length <= NAMED)
        return found.length ? { id: { in: found.map((item) => item.id) } } : NONE
      const before = kept
      kept = new Set(found.map((item) => item.id).filter((id) => before?.has(id) ?? true))
      return ALL
    }
    // What holds the view, as a dashboard holds its blocks: nothing is counted outside of it.
    const outer = asked.within
    const bounds = outer ? and([await matching(outer.q), holding(outer.slice)]) : ALL
    const filtered = and([allowed, bounds, await matching(asked.q)])
    const sliced = and([filtered, holding(asked.slice)])
    const listed = and([sliced, holding(asked.only)])
    const data = reader(db, kept)

    const groupColumn = asked.group ? columns.get(asked.group) : undefined
    const grouped = groupColumn && !groupColumn.many ? groupColumn : undefined
    // Items come group by group, then in the order asked.
    const rules: SortRule[] = [
      ...(grouped ? [{ field: grouped.key, dir: "asc" as const }] : []),
      ...asked.sort.filter((rule) => rule.field !== grouped?.key),
    ].filter((rule) => columns.get(rule.field)?.many === false)
    const limit = Math.min(asked.limit ?? LIMIT, maxLimit)
    const start = decode(asked.cursor, described.id, range)
    const paged = async (): Promise<{ rows: Row[]; next?: Token }> => {
      if (!limit) return { rows: [] }
      // What is matched here is paged here too.
      const segments = data.kept ? undefined : await segmentsOf(data, listed, rules)
      return segments
        ? await page(data, listed, segments, orderByOf(rules, described), start, limit)
        : await sortedPage(data, listed, rules, start, limit)
    }
    const { rows, next } = await paged()

    const all = [...columns.values()]
    const items = rows.map((row) => shown(parseRow(raw(row, all))))
    const answer: ViewResponse = {
      items,
      total: await data.count(listed),
      ...(next ? { next: encode(next) } : {}),
    }
    if (asked.itemsOnly) return answer

    const summed = asked.aggregate.field ? columns.get(asked.aggregate.field) : undefined
    const totals: Aggregate = summed ? asked.aggregate : { op: "count" }
    answer.aggregate = summed ? await figure(data, listed, summed, totals) : answer.total
    if (grouped) answer.groups = await groupsOf(data, sliced, grouped, totals, { spreads: true })
    const across = asked.columnsBy ? columns.get(asked.columnsBy) : undefined
    if (across && !across.many)
      answer.columns = await groupsOf(data, sliced, across, totals, { spreads: false })
    /** Every item, with these fields and those of the sort, in the order of the view. */
    const whole = async (named: (string | undefined)[]): Promise<Item[]> => {
      const wanted = [...new Set([...named, ...asked.sort.map((rule) => rule.field)])]
      const drawn = wanted.flatMap((key) => columns.get(key as string) ?? [])
      return sortItems(await data.read(sliced, drawn), fields, asked.sort)
    }
    if (asked.roadmap) {
      const dated = (key: string | undefined): boolean => fields[key as string]?.type === "date"
      const { start, end, markers } = asked.roadmap
      const dates = {
        ...(dated(start) ? { start: start as string } : {}),
        ...(dated(end) ? { end: end as string } : {}),
        markers: markers.filter(dated),
      }
      // A marked item names itself and its group: its row may not be there yet.
      const items = await whole([
        dates.start,
        dates.end,
        ...dates.markers,
        titleField(fields),
        grouped?.key,
      ])
      answer.roadmap = summarizeRoadmap(items, fields, dates)
    }
    if (asked.chart) {
      // The items are ordered as the view has them: some drawings keep that order.
      answer.chart = buildChartModel(await whole(chartFields(asked.chart)), fields, asked.chart, {
        today: filter.today,
        ...(asked.locale ? { locale: asked.locale } : {}),
      })
    }
    const sliceColumn = asked.sliceBy ? columns.get(asked.sliceBy) : undefined
    if (sliceColumn) {
      const slices = await tally(data, filtered, sliceColumn)
      answer.slices = [...slices].map(([value, amount]) => ({ value, count: amount }))
    }
    return answer
  }

  return { fields, query }
}
