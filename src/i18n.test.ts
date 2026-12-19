import assert from "node:assert/strict"
import { test } from "node:test"
import { createTranslator, en, formatDate, formatNumber, fr } from "./i18n.ts"

test("both dictionaries have the same keys", () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort())
})

test("the translator picks the locale, overrides and interpolation", () => {
  assert.equal(createTranslator()("layout.table"), "Table")
  assert.equal(createTranslator({ locale: "fr-FR" })("layout.table"), "Tableau")
  assert.equal(createTranslator({ locale: "de" })("layout.board"), "Board")
  assert.equal(createTranslator({ messages: { "layout.table": "Grid" } })("layout.table"), "Grid")
  assert.equal(createTranslator()("common.items", { n: 3 }), "3 items")
  assert.equal(createTranslator()("common.items"), "{n} items")
  assert.equal(createTranslator()("common.items", { other: 1 }), "{n} items")
})

test("a custom t wins and may decline", () => {
  const t = createTranslator({ t: (key) => (key === "layout.table" ? "T!" : undefined) })
  assert.equal(t("layout.table"), "T!")
  assert.equal(t("layout.board"), "Board")
})

test("number and date formatting use Intl", () => {
  assert.equal(formatNumber(1234.5678, "en"), "1,234.57")
  assert.equal(formatNumber(2), "2")
  assert.equal(formatDate("2026-03-04", "en"), "Mar 4, 2026")
  assert.equal(formatDate("2026-03-04T10:00:00Z"), "Mar 4, 2026")
  assert.equal(formatDate("soon"), "soon")
})
