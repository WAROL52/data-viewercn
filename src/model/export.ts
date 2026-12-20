/** Items as a file: CSV for a spreadsheet, JSON for a program. */
import { type Fields, type Item, valueKey } from "./fields.ts"

/** Text a spreadsheet would run as a formula, when it opens the file. */
const FORMULA = /^[=+\-@\t\r]/

function csvCell(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/**
 * The named fields of the items as CSV (RFC 4180). A choice is written as its label, numbers and
 * dates as they are stored, so that they can be read back.
 */
export function toCsv(items: Item[], fields: Fields, columns: string[]): string {
  const value = (key: string, item: Item): string => {
    const def = fields[key]
    const raw = valueKey(def, item[key])
    if (def?.type === "select") return def.options?.find((o) => o.value === raw)?.label ?? raw
    // Only what people type can hold a formula: a negative number stays a number.
    return def?.type === "text" && FORMULA.test(raw) ? `'${raw}` : raw
  }
  return [
    columns.map((key) => csvCell(fields[key]?.label ?? key)),
    ...items.map((item) => columns.map((key) => csvCell(value(key, item)))),
  ]
    .map((line) => line.join(","))
    .join("\r\n")
}

/** The id and the named fields of each item. */
export function toJson(items: Item[], columns: string[]): string {
  return JSON.stringify(
    items.map((item) => Object.fromEntries(["id", ...columns].map((key) => [key, item[key]]))),
    null,
    2,
  )
}
