/** Client-side processing (Q3): filter, slice, sort, group, aggregate; plus the server contract. */

import type { ChartModel } from "./chart"
import {
  compareValues,
  dateBucket,
  type Fields,
  type Item,
  optionLabel,
  unitOfBucket,
  valueKey,
} from "./fields"
import { type MatchContext, matchQuery, parseQuery, type Query } from "./query"
import type { RoadmapDates, RoadmapSummary } from "./roadmap"
import type { AggOp, Aggregate, ChartConfig, SortRule, ViewState } from "./state"

/** What a data source can do (Q17, Q18). The UI never offers more than this. */
export interface Capabilities {
  maxSortFields: number
  aggregates: AggOp[]
  group: boolean
}
export const clientCapabilities: Capabilities = {
  maxSortFields: Number.POSITIVE_INFINITY,
  aggregates: ["count", "sum", "avg", "min", "max"],
  group: true,
}

/** Trims a state to what the capabilities allow. */
export function clampState(state: ViewState, caps: Capabilities): ViewState {
  const next: ViewState = { ...state, sort: state.sort.slice(0, caps.maxSortFields) }
  if (!caps.aggregates.includes(next.aggregate.op)) next.aggregate = { op: "count" }
  if (!caps.group) {
    next.group = undefined
    next.slice = undefined
    next.sliceValue = undefined
  }
  return next
}

export function filterItems(items: Item[], fields: Fields, q: string, ctx?: MatchContext): Item[] {
  const query = parseQuery(q)
  return query.groups.length === 0 ? items : items.filter((i) => matchQuery(query, i, fields, ctx))
}

export function sliceItems(items: Item[], fields: Fields, key?: string, value?: string): Item[] {
  if (!key || value === undefined) return items
  const def = fields[key]
  // A date axis of a chart is cut in buckets, which stand for every day they hold.
  const unit = def?.type === "date" && value ? unitOfBucket(value) : undefined
  return items.filter((i) => {
    const cell = valueKey(def, i[key])
    return (unit ? dateBucket(cell, unit) : cell) === value
  })
}

export function sortItems(items: Item[], fields: Fields, rules: SortRule[]): Item[] {
  if (rules.length === 0) return items
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      for (const rule of rules) {
        const def = fields[rule.field]
        const va = valueKey(def, a.item[rule.field])
        const vb = valueKey(def, b.item[rule.field])
        if (va === vb) continue
        if (va === "") return 1
        if (vb === "") return -1
        const c = compareValues(def, va, vb)
        return rule.dir === "desc" ? -c : c
      }
      return a.index - b.index
    })
    .map((x) => x.item)
}

/** count, or sum/avg/min/max of a numeric (or, for min/max, date) field. Null when nothing applies. */
export function aggregate(items: Item[], agg: Aggregate, fields: Fields): number | string | null {
  if (agg.op === "count" || !agg.field) return items.length
  const def = fields[agg.field]
  const cells = items.map((i) => valueKey(def, i[agg.field as string])).filter((v) => v !== "")
  if (def?.type === "date" && (agg.op === "min" || agg.op === "max")) {
    if (cells.length === 0) return null
    const sorted = cells.slice().sort()
    return (agg.op === "min" ? sorted[0] : sorted[sorted.length - 1]) as string
  }
  const numbers = cells.map(Number).filter((n) => !Number.isNaN(n))
  if (numbers.length === 0) return null
  const sum = numbers.reduce((a, b) => a + b, 0)
  if (agg.op === "sum") return sum
  if (agg.op === "avg") return sum / numbers.length
  return agg.op === "min" ? Math.min(...numbers) : Math.max(...numbers)
}

export interface Group {
  /** "" is the group of items with no value. */
  key: string
  label: string
  items: Item[]
  aggregate: number | string | null
  /** How many items it holds, when a server counted more than it sent. */
  count?: number
  /** How they spread over another choice field, as a server counted it. */
  spread?: ServerGroup["spread"]
}

/** Group keys in field order: select options first, then the rest sorted, empty last. */
export function orderedKeys(fields: Fields, key: string, seen: Iterable<string>): string[] {
  const def = fields[key]
  const set = new Set(seen)
  const known = (def?.options ?? []).map((o) => o.value).filter((v) => set.has(v))
  const rest = [...set]
    .filter((v) => v !== "" && !known.includes(v))
    .sort((a, b) => compareValues(def, a, b))
  return [...known, ...rest, ...(set.has("") ? [""] : [])]
}

export function groupItems(items: Item[], fields: Fields, key: string, agg: Aggregate): Group[] {
  const def = fields[key]
  const buckets = new Map<string, Item[]>()
  for (const item of items) {
    const k = valueKey(def, item[key])
    // Appended, not copied: a group may hold most of the items.
    const list = buckets.get(k)
    if (list) list.push(item)
    else buckets.set(k, [item])
  }
  return orderedKeys(fields, key, buckets.keys()).map((k) => {
    const list = buckets.get(k) as Item[]
    return {
      key: k,
      label: k === "" ? "" : optionLabel(def, k),
      items: list,
      aggregate: aggregate(list, agg, fields),
    }
  })
}

export interface SliceValue {
  value: string
  label: string
  count: number
}

/** The values of the slice panel with counts. Select options with no item show up as 0. */
export function sliceValues(items: Item[], fields: Fields, key: string): SliceValue[] {
  const def = fields[key]
  const counts = new Map<string, number>()
  for (const o of def?.options ?? []) counts.set(o.value, 0)
  for (const item of items) {
    const k = valueKey(def, item[key])
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return orderedKeys(fields, key, counts.keys()).map((value) => ({
    value,
    label: value === "" ? "" : optionLabel(def, value),
    count: counts.get(value) as number,
  }))
}

export interface ViewResult {
  /** Items after filter, slice and sort. */
  items: Item[]
  groups: Group[] | null
  /** Items after the filter only, which is what the slice counts are made from. */
  filtered: Item[]
  total: number
  /** The numbers of the board's columns, when a server counted them. */
  columns?: ServerGroup[]
  /** The calculation over every item, when a server made it over more than it sent. */
  aggregate?: number | string | null
  /** The chart, when a server built it. */
  chart?: ChartModel
  /** The axis and markers of a roadmap, when a server summed them up. */
  roadmap?: RoadmapSummary
  /** The counts of the slice panel, when a server made them over more than it sent. */
  slices?: { value: string; count: number }[]
}

/**
 * One item for each id: the last value given, at the first place, as the pages of a server are put
 * together. The same array when no id comes twice.
 */
export function uniqueItems(items: Item[]): Item[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  return byId.size === items.length ? items : [...byId.values()]
}

export function runView(
  items: Item[],
  fields: Fields,
  state: ViewState,
  ctx?: MatchContext,
): ViewResult {
  const filtered = filterItems(uniqueItems(items), fields, state.q, ctx)
  const sliced = sliceItems(filtered, fields, state.slice, state.sliceValue)
  const sorted = sortItems(sliced, fields, state.sort)
  return {
    items: sorted,
    filtered,
    total: sorted.length,
    groups: state.group ? groupItems(sorted, fields, state.group, state.aggregate) : null,
  }
}

/** The normalized request a server-side data source receives (Q3). */
export interface ViewRequest {
  q: string
  query: Query
  sort: SortRule[]
  group?: string
  slice?: { field: string; value: string }
  /** The field of the slice panel, whose values are to be counted. */
  sliceBy?: string
  aggregate: Aggregate
  /** Where the next page starts: the `next` of the previous answer, sent back as it is. */
  cursor?: string
  /** How many items a page holds; none when only the numbers are wanted. */
  limit?: number
  /** Only the items holding this value: a column of a board, read on its own. */
  only?: { field: string; value: string }
  /** The field of the columns of a board, to be counted. */
  columnsBy?: string
  /** No numbers, when another request has them. */
  itemsOnly?: boolean
  /** The chart to build over every matching item, its names written for `locale`. */
  chart?: ChartConfig
  locale?: string
  /** What the view is held within, as a dashboard holds its blocks: their filters add up. */
  within?: Pick<ViewRequest, "q" | "slice">
  /** The dates of a roadmap, to be summed up over every item. */
  roadmap?: RoadmapDates
}
/** A group counted over every item of it, whether or not its items have been sent. */
export interface ServerGroup {
  key: string
  count: number
  aggregate: number | string | null
  /** How its items spread over another choice field, by value. */
  spread?: { field: string; counts: { value: string; count: number }[] }
}
export interface ViewResponse {
  items: Item[]
  /** How many items match, over all pages. */
  total: number
  /** The calculation the view asks for, over every item that matches. */
  aggregate?: number | string | null
  /** Left out on the last page. */
  next?: string
  groups?: ServerGroup[]
  /** The columns of the `columnsBy` field that hold items. */
  columns?: ServerGroup[]
  chart?: ChartModel
  roadmap?: RoadmapSummary
  /** How many items hold each value of the `sliceBy` field, the slice itself aside. */
  slices?: { value: string; count: number }[]
}
export type DataSource =
  | Item[]
  | { query(request: ViewRequest): Promise<ViewResponse>; capabilities?: Capabilities }

export function toRequest(state: ViewState): ViewRequest {
  return {
    q: state.q,
    query: parseQuery(state.q),
    sort: state.sort,
    ...(state.group ? { group: state.group } : {}),
    ...(state.slice && state.sliceValue !== undefined
      ? { slice: { field: state.slice, value: state.sliceValue } }
      : {}),
    ...(state.slice ? { sliceBy: state.slice } : {}),
    aggregate: state.aggregate,
  }
}

/** The request of a view held within another: the order of that one settles what its own leaves. */
export function heldRequest(state: ViewState, outer: ViewState): ViewRequest {
  const request = toRequest(state)
  const { q, slice } = toRequest(outer)
  const sorted = new Set(request.sort.map((rule) => rule.field))
  return {
    ...request,
    sort: [...request.sort, ...outer.sort.filter((rule) => !sorted.has(rule.field))],
    within: { q, ...(slice ? { slice } : {}) },
  }
}

/**
 * The view of the pages a server has sent so far, with its numbers over every item. `items` are
 * all of the pages, `answer` what the last one said.
 */
export function serverResult(
  items: Item[],
  answer: Pick<
    ViewResponse,
    "total" | "groups" | "slices" | "columns" | "chart" | "aggregate" | "roadmap"
  >,
  fields: Fields,
  group?: string,
): ViewResult {
  const def = fields[group as string]
  return {
    items,
    filtered: items,
    total: answer.total,
    groups:
      answer.groups?.map(({ key, count, aggregate, spread }) => ({
        key,
        label: key === "" ? "" : optionLabel(def, key),
        items: items.filter((item) => valueKey(def, item[group as string]) === key),
        aggregate,
        count,
        ...(spread ? { spread } : {}),
      })) ?? null,
    ...(answer.slices ? { slices: answer.slices } : {}),
    ...(answer.columns ? { columns: answer.columns } : {}),
    ...(answer.chart ? { chart: answer.chart } : {}),
    ...(answer.roadmap ? { roadmap: answer.roadmap } : {}),
    ...(answer.aggregate === undefined ? {} : { aggregate: answer.aggregate }),
  }
}

/** The values of the slice panel from a server's counts, in the order of the field. */
export function slicesOf(
  fields: Fields,
  key: string,
  counts: { value: string; count: number }[],
): SliceValue[] {
  const def = fields[key]
  const found = new Map((def?.options ?? []).map((o) => [o.value, 0]))
  for (const { value, count } of counts) found.set(value, count)
  return orderedKeys(fields, key, found.keys()).map((value) => ({
    value,
    label: value === "" ? "" : optionLabel(def, value),
    count: found.get(value) as number,
  }))
}

/** Resolves a data source to the visible items and groups. Arrays run here; servers decide themselves. */
export async function resolveView(
  source: DataSource,
  fields: Fields,
  state: ViewState,
  ctx?: MatchContext,
): Promise<ViewResult> {
  if (Array.isArray(source)) return runView(source, fields, state, ctx)
  const caps = source.capabilities ?? clientCapabilities
  const clamped = clampState(state, caps)
  const response = await source.query(toRequest(clamped))
  return {
    items: response.items,
    filtered: response.items,
    total: response.total,
    groups: clamped.group
      ? groupItems(response.items, fields, clamped.group, clamped.aggregate)
      : null,
  }
}

/** The label of a group key for display. `empty` is the translated "No value". */
export function groupLabel(fields: Fields, key: string, groupKey: string, empty: string): string {
  return groupKey === "" ? empty : optionLabel(fields[key], groupKey)
}
