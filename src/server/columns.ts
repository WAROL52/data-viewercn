/**
 * What a zod schema says may leave the server: the fields of the view, and where each is read in the
 * database.
 */
import { z } from "zod"
import {
  type FieldDef,
  type Fields,
  fieldsFromSchema,
  type JsonSchemaProperty,
} from "../model/fields"

/** Where a field is read: a column (`"estimate"`), or a column of a relation (`"assignee.name"`). */
export type ColumnMap = Record<string, string>

export interface Column {
  key: string
  /** Set when the value is in another table. */
  relation?: string
  name: string
  /** A list, read through a relation to many. */
  many: boolean
  /** May be empty. */
  nullable: boolean
  /** A date stored as a date and time, not as `YYYY-MM-DD` text. */
  datetime: boolean
  /** An enum of the database, which can only be compared with its own values. */
  enum: boolean
  def: FieldDef
}

export interface Described {
  fields: Fields
  /** What the `id` of an item is. */
  id: "number" | "string"
  /** By field key. `id` is always read and is not one of them unless the schema names it a field. */
  columns: Map<string, Column>
}

interface Def {
  type: string
  coerce?: boolean
  checks?: { _zod: { def: { check: string } } }[]
  innerType?: z.core.$ZodType
  element?: z.core.$ZodType
  options?: z.core.$ZodType[]
}

/**
 * Whether a schema gives another value than the one it reads. Groups, counts, charts and filters
 * are made from the database: a rewriting would hide a value in the items only.
 */
function rewrites(schema: z.core.$ZodType): boolean {
  const def = schema._zod.def as unknown as Def
  if (["pipe", "transform", "catch"].includes(def.type) || def.coerce) return true
  if (def.checks?.some((check) => check._zod.def.check === "overwrite")) return true
  const inner = [def.innerType, def.element, ...(def.options ?? [])]
  return inner.some((one) => one !== undefined && rewrites(one))
}

interface Node extends JsonSchemaProperty {
  anyOf?: Node[]
  items?: Node
}

/** A property without what says it may be empty. */
function unwrap(node: Node): { node: Node; nullable: boolean } {
  // zod writes it as a list of types, or as two schemas to choose from.
  if (Array.isArray(node.type))
    return {
      node: { ...node, type: node.type.find((t) => t !== "null") },
      nullable: node.type.includes("null"),
    }
  const options = node.anyOf?.filter((o) => o.type !== "null")
  return options?.length === 1
    ? { node: options[0] as Node, nullable: true }
    : { node, nullable: false }
}

/**
 * The fields of `schema`, an object with an `id`. `overrides` add what a schema can't say (labels,
 * option colors), and `columns` where a field is not a column of the same name.
 */
export function describe(
  schema: z.ZodObject,
  columns: ColumnMap = {},
  overrides: Record<string, Partial<FieldDef>> = {},
): Described {
  for (const [key, property] of Object.entries(schema.shape))
    if (rewrites(property as z.core.$ZodType))
      throw new Error(
        `data-viewercn: field "${key}" changes its value: the schema chooses what leaves, it does not rewrite it`,
      )
  if (rewrites(schema.clone({ ...schema.def, shape: {} })))
    throw new Error("data-viewercn: the schema changes its values: it can only choose what leaves")
  const json = z.toJSONSchema(schema, {
    io: "output",
    unrepresentable: "any",
    override: (context) => {
      if ((context.zodSchema as z.core.$ZodType)._zod.def.type === "date")
        Object.assign(context.jsonSchema, { type: "string", format: "date-time" })
    },
  }) as { properties: Record<string, Node>; required?: string[] }
  if (!json.properties.id) throw new Error("data-viewercn: the schema needs an `id`")

  const found = new Map<string, Column>()
  const fields: Fields = {}
  for (const [key, property] of Object.entries(json.properties)) {
    if (key === "id") continue
    const outer = unwrap(property)
    const many = outer.node.type === "array"
    const inner = many ? unwrap(outer.node.items as Node).node : outer.node
    const read = fieldsFromSchema({ properties: { [key]: inner } })[key]
    if (!read) throw new Error(`data-viewercn: field "${key}" has a type that can't be shown`)
    const def = { ...read, ...overrides[key] }
    const path = (columns[key] ?? key).split(".")
    if (path.length > 2 || (many && path.length !== 2))
      throw new Error(
        many
          ? `data-viewercn: list "${key}" needs a column of a relation, as "relation.column"`
          : `data-viewercn: field "${key}" can go through one relation at most`,
      )
    fields[key] = many ? { ...def, sortable: false } : def
    found.set(key, {
      key,
      ...(path.length === 2 ? { relation: path[0] as string } : {}),
      name: path.at(-1) as string,
      many,
      nullable: outer.nullable || !json.required?.includes(key),
      datetime: inner.format === "date-time",
      enum: false,
      def: fields[key] as FieldDef,
    })
  }
  const id = json.properties.id.type === "string" ? "string" : "number"
  return { fields, id, columns: found }
}
