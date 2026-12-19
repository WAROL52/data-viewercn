/** Field model (decision Q2): explicit definitions, optionally pre-filled from a JSON Schema. */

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

export function fieldLabel(key: string, def: FieldDef | undefined): string {
  return def?.label ?? key
}

/** Canonical string form of a cell, used to group, slice and compare. Empty cells give "". */
export function valueKey(def: FieldDef | undefined, value: unknown): string {
  if (value === null || value === undefined || value === "") return ""
  if (def?.type === "date") return String(value).slice(0, 10)
  return String(value)
}

export function optionLabel(def: FieldDef | undefined, value: string): string {
  return def?.options?.find((o) => o.value === value)?.label ?? value
}

/** Order of `a` and `b` for this field type. Empty cells are the caller's concern. */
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
