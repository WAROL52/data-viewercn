/** Field model (decision Q2): explicit definitions, optionally pre-filled from a JSON Schema. */
import { dateFormat } from "./intl"

export type Item = Record<string, unknown>
export type FieldType = "text" | "number" | "date" | "select" | "boolean"

export interface SelectOption {
  value: string
  label?: string
  color?: string
  /** The dates of an iteration, `YYYY-MM-DD`, for `@current` and `@next`. */
  start?: string
  end?: string
}

export interface FieldDef {
  type: FieldType
  label?: string
  options?: SelectOption[]
  /** Cells and the detail panel may edit this field through `onItemChange` (Q7). Default: true. */
  editable?: boolean
  /** Whether the view can be sorted by this field: a server can't order by a list. Default: true. */
  sortable?: boolean
}

export type Fields = Record<string, FieldDef>
type FieldInit = Omit<FieldDef, "type" | "options">

export const field = {
  text: (init: FieldInit = {}): FieldDef => ({ ...init, type: "text" }),
  number: (init: FieldInit = {}): FieldDef => ({ ...init, type: "number" }),
  date: (init: FieldInit = {}): FieldDef => ({ ...init, type: "date" }),
  boolean: (init: FieldInit = {}): FieldDef => ({ ...init, type: "boolean" }),
  select: (options: SelectOption[], init: FieldInit = {}): FieldDef => ({
    ...init,
    type: "select",
    options,
  }),
}

export function defineFields<const F extends Fields>(fields: F): F {
  return fields
}

export interface JsonSchemaLike {
  properties?: Record<string, JsonSchemaProperty>
}
export interface JsonSchemaProperty {
  type?: string | string[]
  format?: string
  title?: string
  enum?: unknown[]
}

/** Builds field definitions from a JSON Schema object. Nested objects and arrays are skipped. */
export function fieldsFromSchema(schema: JsonSchemaLike): Fields {
  const fields: Fields = {}
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    const type = Array.isArray(prop.type) ? prop.type.find((t) => t !== "null") : prop.type
    const label = prop.title ?? key
    if (prop.enum) {
      fields[key] = field.select(
        prop.enum.map((value) => ({ value: String(value) })),
        { label },
      )
    } else if (type === "number" || type === "integer") fields[key] = field.number({ label })
    else if (type === "boolean") fields[key] = field.boolean({ label })
    else if (type === "string" && (prop.format === "date" || prop.format === "date-time"))
      fields[key] = field.date({ label })
    else if (type === "string" || type === undefined) fields[key] = field.text({ label })
  }
  return fields
}

const DAY = /^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/
/** Beyond these, repeated texts are names or prose rather than choices. */
const CHOICES = { distinct: 12, length: 40 }

/** `due_date` and `dueDate` read "Due date". */
function labelOf(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key
}

function inferField(values: unknown[], label: string): FieldDef {
  if (values.length === 0) return field.text({ label })
  if (values.every((v) => typeof v === "boolean")) return field.boolean({ label })
  if (values.every((v) => typeof v === "number")) return field.number({ label })
  if (!values.every((v): v is string => typeof v === "string")) return field.text({ label })
  if (values.every((v) => DAY.test(v))) return field.date({ label })
  const distinct = [...new Set(values)]
  const choices =
    distinct.length < values.length &&
    distinct.length <= CHOICES.distinct &&
    distinct.every((v) => v.length <= CHOICES.length)
  return choices
    ? field.select(
        distinct.map((value) => ({ value })),
        { label },
      )
    : field.text({ label })
}

/**
 * Builds field definitions from sample items: a starting point to read over. `id`, nested objects
 * and lists are skipped; a text whose values repeat becomes a choice.
 */
export function inferFields(items: Item[]): Fields {
  const columns = new Map<string, unknown[]>()
  for (const item of items)
    for (const [key, value] of Object.entries(item)) {
      if (key === "id" || (value !== null && typeof value === "object")) continue
      const values = columns.get(key) ?? []
      if (value !== null && value !== undefined && value !== "") values.push(value)
      columns.set(key, values)
    }
  return Object.fromEntries(
    [...columns].map(([key, values]) => [key, inferField(values, labelOf(key))]),
  )
}

export function fieldLabel(key: string, def: FieldDef | undefined): string {
  return def?.label ?? key
}

/** Canonical string form of a cell, used to group, slice and compare. Empty cells give "". */
export function valueKey(def: FieldDef | undefined, value: unknown): string {
  if (value === null || value === undefined || value === "") return ""
  if (def?.type === "date") return String(value).slice(0, 10)
  // A list, like the labels of an item.
  if (Array.isArray(value)) return value.join(", ")
  return String(value)
}

/** What dates can be gathered by. */
export type DateUnit = "day" | "week" | "month" | "quarter" | "year"

/** The bucket a `YYYY-MM-DD` day falls in: `2026-W10`, `2026-03`, `2026-Q1`, `2026`. */
export function dateBucket(day: string, unit: DateUnit): string {
  if (!day || unit === "day") return day
  if (unit === "year") return day.slice(0, 4)
  if (unit === "month") return day.slice(0, 7)
  if (unit === "quarter") return `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`
  // ISO weeks: a week belongs to the year of its Thursday.
  const thursday = new Date(`${day}T00:00:00Z`)
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7))
  const year = thursday.getUTCFullYear()
  const week = 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / 604_800_000)
  return `${year}-W${String(week).padStart(2, "0")}`
}

/** What a bucket gathers, read from how it is written. */
export function unitOfBucket(key: string): DateUnit {
  if (key.length === 4) return "year"
  if (key[5] === "Q") return "quarter"
  if (key[5] === "W") return "week"
  return key.length === 7 ? "month" : "day"
}

/** A bucket as the reader says it; anything else comes back as it is. */
export function formatBucket(key: string, locale: string): string {
  if (!/^\d{4}-/.test(key)) return key
  const french = locale.startsWith("fr")
  const unit = unitOfBucket(key)
  if (unit === "quarter" || unit === "week") {
    const letter = unit === "week" ? (french ? "S" : "W") : french ? "T" : "Q"
    return `${letter}${key.slice(6)} ${key.slice(0, 4)}`
  }
  const date = new Date(unit === "month" ? `${key}-01` : key)
  return dateFormat(locale, {
    ...(unit === "day" ? { day: "numeric" } : {}),
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

export function optionLabel(def: FieldDef | undefined, value: string): string {
  return def?.options?.find((o) => o.value === value)?.label ?? value
}

/** Order of `a` and `b` for this field type. Empty cells are the caller's concern. */
/** Whether a text is a day of the calendar, or a month or a year, as a date is bounded by. */
export function isDateBound(text: string): boolean {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(text)) return false
  const day = `${text}${text.length === 4 ? "-01-01" : text.length === 7 ? "-01" : ""}`
  const read = new Date(`${day}T00:00:00Z`)
  // The 31st of February is read as a day of March: it is none.
  return !Number.isNaN(read.getTime()) && read.toISOString().startsWith(day)
}

export function compareValues(def: FieldDef | undefined, a: string, b: string): number {
  if (def?.type === "number") return Number(a) - Number(b)
  if (def?.type === "select" && def.options) {
    const values = def.options.map((o) => o.value)
    const ia = values.indexOf(a)
    const ib = values.indexOf(b)
    if (ia !== ib) return (ia < 0 ? values.length : ia) - (ib < 0 ? values.length : ib)
  }
  return a < b ? -1 : a > b ? 1 : 0
}

/** The text that names an item: its first text field with a value, else its id. */
/** The field that names the items: the first text one. It is neither grouped, sliced nor hidden. */
export const titleField = (fields: Fields): string | undefined =>
  Object.keys(fields).find((key) => fields[key]?.type === "text")

export function itemTitle(item: Item, fields: Fields): string {
  for (const [key, def] of Object.entries(fields)) {
    const value = item[key]
    if (def.type === "text" && typeof value === "string" && value !== "") return value
  }
  return String(item.id)
}
