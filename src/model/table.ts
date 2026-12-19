/** Table model (Q14): columns, rows with group headers, the sort cycle and cell text and input. */
import type { ViewResult } from "./engine.ts"
import {
  type FieldDef,
  type Fields,
  fieldLabel,
  type Item,
  optionLabel,
  valueKey,
} from "./fields.ts"
import type { MessageKey } from "./i18n.ts"
import { formatDate, formatNumber } from "./i18n.ts"
import type { SortRule, ViewState } from "./state.ts"

export interface TableColumn {
  key: string
  label: string
  /** The sort this column is under. */
  sort: "asc" | "desc" | "none"
}

export interface TableGroupRow {
  kind: "group"
  key: string
  label: string
  count: number
  aggregate: number | string | null
}

export interface TableItemRow {
  kind: "item"
  id: string
  item: Item
}

export type TableRow = TableGroupRow | TableItemRow

export interface Table {
  columns: TableColumn[]
  rows: TableRow[]
}

/** The sort cycle of a header: ascending, descending, then off. */
export function nextSort(sort: SortRule[], field: string): SortRule[] {
  const current = sort[0]
  if (current?.field !== field) return [{ field, dir: "asc" }]
  return current.dir === "asc" ? [{ field, dir: "desc" }] : []
}

export function buildTable(result: ViewResult, fields: Fields, state: ViewState): Table {
  const keys = state.fields ?? Object.keys(fields)
  const columns = keys.map((key) => ({
    key,
    label: fieldLabel(key, fields[key]),
    sort: state.sort[0]?.field === key ? (state.sort[0].dir as "asc" | "desc") : ("none" as const),
  }))
  const asRow = (item: Item): TableItemRow => ({ kind: "item", id: String(item.id), item })
  const rows: TableRow[] = result.groups
    ? result.groups.flatMap((g) => [
        {
          kind: "group" as const,
          key: g.key,
          label: g.label,
          count: g.items.length,
          aggregate: g.aggregate,
        },
        ...g.items.map(asRow),
      ])
    : result.items.map(asRow)
  return { columns, rows }
}

/** What a cell shows. Empty cells give "". */
export function cellText(def: FieldDef | undefined, value: unknown, locale = "en"): string {
  const key = valueKey(def, value)
  if (key === "") return ""
  if (def?.type === "select") return optionLabel(def, key)
  if (def?.type === "number") return formatNumber(Number(key), locale)
  if (def?.type === "date") return formatDate(key, locale)
  if (def?.type === "boolean") return key === "true" ? "✓" : "✗"
  return key
}

export function formatAggregate(value: number | string | null, locale = "en"): string {
  if (value === null) return "–"
  return typeof value === "number" ? formatNumber(value, locale) : formatDate(value, locale)
}

/** Whether a field may be edited in place (Q7). */
export function isEditable(def: FieldDef | undefined): boolean {
  return def !== undefined && def.editable !== false
}

export type CellInput =
  | { ok: true; value: unknown }
  | { ok: false; error: MessageKey; params?: Record<string, string> }

/** Turns what the user typed into the value to store, or says why it can't be. Empty clears the cell. */
export function parseCell(def: FieldDef, text: string): CellInput {
  const raw = text.trim()
  if (raw === "") return { ok: true, value: null }
  if (def.type === "number") {
    const value = Number(raw)
    return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: "edit.invalidNumber" }
  }
  if (def.type === "date") {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`))
    return valid ? { ok: true, value: raw } : { ok: false, error: "edit.invalidDate" }
  }
  if (def.type === "select") {
    const options = def.options ?? []
    const wanted = raw.toLowerCase()
    const match = options.find(
      (o) => o.value.toLowerCase() === wanted || (o.label ?? o.value).toLowerCase() === wanted,
    )
    return match
      ? { ok: true, value: match.value }
      : {
          ok: false,
          error: "edit.invalidOption",
          params: { options: options.map((o) => o.label ?? o.value).join(", ") },
        }
  }
  if (def.type === "boolean")
    return { ok: true, value: ["true", "1", "yes", "oui", "✓"].includes(raw.toLowerCase()) }
  return { ok: true, value: raw }
}
