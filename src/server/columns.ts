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
} from "../model/fields.ts"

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
  def: FieldDef
}

export interface Described {
  fields: Fields
  /** By field key. `id` is always read and is not one of them unless the schema names it a field. */
  columns: Map<string, Column>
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
      def: fields[key] as FieldDef,
    })
  }
  return { fields, columns: found }
}
