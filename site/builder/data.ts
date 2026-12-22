/** The application's own data: its fields, and a few rows to see them with. */
import { z } from "zod"
import {
  type FieldDef,
  type Fields,
  type Item,
  inferFields,
  type SelectOption,
  valueKey,
} from "../../src/model/fields"
import { isSafeValue } from "./values"

export interface BuilderData {
  fields: Fields
  /** Rows the reader gave: kept in the browser, and never written anywhere else. */
  sample: Item[]
}

const SAMPLE = 100
const RESERVED = new Set(["id", "__proto__", "constructor", "prototype"])
export const isFieldKey = (key: string): boolean =>
  key !== "" && key.length <= 60 && !RESERVED.has(key)

const text = z.string().max(200)
const option = z
  .object({
    value: text,
    label: text.optional().catch(undefined),
    color: text.refine(isSafeValue).optional().catch(undefined),
  })
  .transform(
    ({ value, label, color }): SelectOption => ({
      value,
      ...(label ? { label } : {}),
      ...(color ? { color } : {}),
    }),
  )
const definition = z.object({
  type: z.enum(["text", "number", "date", "select", "boolean"]),
  label: text.optional().catch(undefined),
  editable: z.boolean().optional().catch(undefined),
  options: z.array(z.unknown()).max(100).optional().catch(undefined),
})
const record = z.record(z.string(), z.unknown())
const scalar = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()])

function readField(data: unknown): FieldDef | undefined {
  const read = definition.safeParse(data)
  if (!read.success) return undefined
  const { type, label, editable, options } = read.data
  return {
    type,
    ...(label ? { label } : {}),
    ...(editable === false ? { editable } : {}),
    ...(type === "select"
      ? {
          options: (options ?? []).flatMap((o) => {
            const known = option.safeParse(o)
            return known.success ? [known.data] : []
          }),
        }
      : {}),
  }
}

/** Rows with their fields only, as plain values, each with its own id. */
function readSample(rows: unknown[], fields: Fields): Item[] {
  const taken = new Set<unknown>()
  let next = 1
  return rows.slice(0, SAMPLE).flatMap((row) => {
    const read = record.safeParse(row)
    if (!read.success || Array.isArray(row)) return []
    let id: unknown = read.data.id
    if ((typeof id !== "number" && typeof id !== "string") || taken.has(id)) {
      while (taken.has(next)) next++
      id = next
    }
    taken.add(id)
    const values = Object.keys(fields).flatMap((key) => {
      const value = scalar.safeParse(read.data[key])
      return Object.hasOwn(read.data, key) && value.success ? [[key, value.data] as const] : []
    })
    return [{ id, ...Object.fromEntries(values) }]
  })
}

/** Anything, stored or imported, read as data: `undefined` when there is no field to show. */
export function readData(data: unknown): BuilderData | undefined {
  const read = z.object({ fields: record, sample: z.array(z.unknown()).catch([]) }).safeParse(data)
  if (!read.success) return undefined
  const fields = Object.fromEntries(
    Object.entries(read.data.fields)
      .slice(0, 40)
      .flatMap(([key, value]) => {
        const def = isFieldKey(key) ? readField(value) : undefined
        return def ? [[key, def] as const] : []
      }),
  )
  if (Object.keys(fields).length === 0) return undefined
  return { fields, sample: readSample(read.data.sample, fields) }
}

/** A pasted answer of an API: a list, or an object holding one. */
export function parseSample(json: string): BuilderData | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return undefined
  }
  const list = Array.isArray(parsed)
    ? parsed
    : Object.values(record.catch({}).parse(parsed)).find((value) => Array.isArray(value))
  if (!Array.isArray(list)) return undefined
  const rows = list.filter((row): row is Item => record.safeParse(row).success)
  return readData({ fields: inferFields(rows.slice(0, 1000)), sample: rows })
}

export function addField(data: BuilderData): BuilderData {
  let key = "field"
  for (let n = 2; key in data.fields; n++) key = `field${n}`
  return { ...data, fields: { ...data.fields, [key]: { type: "text" } } }
}

export function removeField(data: BuilderData, key: string): BuilderData {
  const { [key]: _, ...fields } = data.fields
  return Object.keys(fields).length === 0 ? data : { ...data, fields }
}

export function moveField(data: BuilderData, key: string, by: -1 | 1): BuilderData {
  const entries = Object.entries(data.fields)
  const from = entries.findIndex(([name]) => name === key)
  const to = from + by
  if (from < 0 || to < 0 || to >= entries.length) return data
  const [moved] = entries.splice(from, 1) as [[string, FieldDef]]
  entries.splice(to, 0, moved)
  return { ...data, fields: Object.fromEntries(entries) }
}

export function renameField(data: BuilderData, key: string, next: string): BuilderData {
  const name = next.trim()
  if (!isFieldKey(name) || name in data.fields) return data
  const rename = <T>(object: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(object).map(([k, v]) => [k === key ? name : k, v]))
  return { fields: rename(data.fields), sample: data.sample.map(rename) }
}

/** The choices a column already has, to start a list of them. */
function choicesOf(data: BuilderData, key: string): SelectOption[] {
  const found = [...new Set(data.sample.map((row) => valueKey(undefined, row[key])))]
    .filter(Boolean)
    .slice(0, 20)
  return (found.length > 0 ? found : ["A", "B"]).map((value) => ({ value }))
}

export function updateField(data: BuilderData, key: string, patch: Partial<FieldDef>): BuilderData {
  const current = data.fields[key]
  if (!current) return data
  const next: FieldDef = { ...current, ...patch }
  if (next.type === "select") next.options ??= choicesOf(data, key)
  // Read back, so that what says nothing is left out.
  const def = readField(next) as FieldDef
  return { ...data, fields: { ...data.fields, [key]: def } }
}

const DAY = 86_400_000
const START = Date.UTC(2026, 2, 2)

/** Rows made up from the fields: the same for the same fields. */
function madeUp(fields: Fields, count: number): Item[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    ...Object.fromEntries(
      Object.entries(fields).map(([key, def], column) => {
        const value = {
          text: () => `${def.label ?? key} ${i + 1}`,
          number: () => ((i * 7 + column * 3) % 13) + 1,
          date: () =>
            new Date(START + ((i * 3 + column * 5) % 60) * DAY).toISOString().slice(0, 10),
          boolean: () => (i + column) % 3 !== 1,
          select: () => def.options?.[(i + (i >> 2)) % (def.options.length || 1)]?.value ?? "",
        }[def.type]()
        return [key, value]
      }),
    ),
  }))
}

export const previewItems = ({ fields, sample }: BuilderData): Item[] =>
  sample.length > 0 ? sample : madeUp(fields, 24)

/** The middle date of the rows, so that a roadmap of them opens on something. */
export function todayOf(rows: Partial<Item>[], fields: Fields): string | undefined {
  const dates = Object.keys(fields).filter((key) => fields[key]?.type === "date")
  const days = rows
    .flatMap((row) => dates.map((key) => valueKey(fields[key], row[key])))
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
    .sort()
  return days[Math.floor(days.length / 2)]
}
