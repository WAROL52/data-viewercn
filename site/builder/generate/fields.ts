/** The fields file: the definitions of a view's data, as code. */
import { defineFields, type FieldDef, type Fields, field } from "../../../src/model/fields"

/** The fields of the documented example, which the guide starts from. */
export const DEFAULT_FIELDS: Fields = defineFields({
  title: field.text({ label: "Title" }),
  status: field.select(
    [
      { value: "Todo", color: "#d97706" },
      { value: "Done", color: "#16a34a" },
    ],
    { label: "Status" },
  ),
  estimate: field.number({ label: "Estimate" }),
  due: field.date({ label: "Due" }),
  urgent: field.boolean({ label: "Urgent", editable: false }),
})

export const literalKey = (key: string): string =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)

/** `{ a: "x", b: false }`, on one line. */
export const inline = (object: object): string =>
  `{ ${Object.entries(object)
    .map(([key, value]) => `${literalKey(key)}: ${JSON.stringify(value)}`)
    .join(", ")} }`

function entry(key: string, { type, options, ...init }: FieldDef): string {
  const given = Object.keys(init).length > 0 ? inline(init) : ""
  if (type !== "select") return `  ${literalKey(key)}: field.${type}(${given}),\n`
  const values = (options ?? []).map((option) => `      ${inline(option)},\n`).join("")
  const last = given ? `    ${given},\n` : ""
  return `  ${literalKey(key)}: field.select(\n    [\n${values}    ],\n${last}  ),\n`
}

export const fieldsFile = (fields: Fields): string =>
  `import { defineFields, field } from "@/data-viewercn/model/fields"

export const fields = defineFields({
${Object.entries(fields)
  .map(([key, def]) => entry(key, def))
  .join("")}})
`
