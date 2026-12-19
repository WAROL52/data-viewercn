import assert from "node:assert/strict"
import { test } from "vitest"
import {
  addRow,
  addSection,
  applyDashboardLists,
  type DashboardDef,
  type DashSection,
  dashboardLists,
  defaultDashboard,
  duplicateSection,
  moveRow,
  moveSection,
  newSection,
  normalize,
  removeRow,
  removeSection,
  shiftSection,
  updateRow,
  updateSection,
} from "./dashboard.ts"

const rowOf = (def: DashboardDef, id: string) => def.sections.find((s) => s.id === id)?.row

test("the default dashboard is already normal", () => {
  const def = defaultDashboard()
  assert.deepEqual(normalize(def), def)
})

test("normalize clamps spans and rehomes sections", () => {
  const def = defaultDashboard()
  const bad: DashboardDef = {
    rows: def.rows,
    sections: [
      { ...(def.sections[0] as object), span: 9, rowSpan: 9, row: "r2" },
      { ...(def.sections[1] as object), span: 0, rowSpan: 0, row: "gone" },
    ] as DashboardDef["sections"],
  }
  const n = normalize(bad)
  assert.deepEqual(
    n.sections.map((s) => [s.row, s.span, s.rowSpan]),
    [
      ["r2", 3, 1],
      ["r1", 1, 1],
    ],
  )
  assert.deepEqual(normalize({ rows: [], sections: [] }).rows, [{ id: "r1", cols: 3, height: "m" }])
})

test("rows can be added, changed, moved and removed", () => {
  let def = defaultDashboard()
  def = addRow(def, 2, "l")
  assert.deepEqual(def.rows[2], { id: "r3", cols: 2, height: "l" })
  assert.equal(addRow(def).rows[3]?.cols, 3)
  def = updateRow(def, "r1", { cols: 2 })
  assert.equal(rowOf(def, "s2"), "r1")
  assert.equal(def.sections.find((s) => s.id === "s2")?.span, 2)
  def = updateRow(def, "r1", { cols: 1 })
  assert.equal(def.sections.find((s) => s.id === "s2")?.span, 1)
  def = moveRow(def, "r1", 1)
  assert.deepEqual(
    def.rows.map((r) => r.id),
    ["r2", "r1", "r3"],
  )
  assert.equal(moveRow(def, "r2", -1), def)
  assert.equal(moveRow(def, "r3", 1), def)
  assert.equal(moveRow(def, "zz", 1), def)
  def = removeRow(def, "r1")
  assert.equal(rowOf(def, "s1"), "r2")
  const first = removeRow(defaultDashboard(), "r1")
  assert.equal(rowOf(first, "s1"), "r2")
  const lone = { rows: [{ id: "r1", cols: 3 as const, height: "m" as const }], sections: [] }
  assert.equal(removeRow(lone, "r1"), lone)
  assert.equal(removeRow(defaultDashboard(), "zz").rows.length, 2)
})

test("sections can be created, edited, duplicated and removed", () => {
  const def = defaultDashboard()
  for (const kind of ["chart", "stat", "table", "text"] as const) {
    const s = newSection(def, kind)
    assert.equal(s.kind, kind)
    assert.equal(s.row, "r2")
    assert.ok(kind === "text" ? s.text === "" : s[kind])
  }
  assert.equal(newSection(def, "text", "r1").row, "r1")
  const added = addSection(def, "stat", "r1")
  assert.equal(added.sections.length, 5)
  assert.equal(added.sections[4]?.id, "s5")
  const updated = updateSection(added, "s5", { title: "New", span: 2, id: "hacked" })
  assert.equal(updated.sections[4]?.title, "New")
  assert.equal(updated.sections[4]?.id, "s5")
  const copy = duplicateSection(updated, "s2")
  assert.equal(copy.sections[2]?.title, "By status (copy)")
  assert.equal(copy.sections[2]?.id, "s6")
  assert.notEqual(copy.sections[2]?.chart, copy.sections[1]?.chart)
  assert.equal(duplicateSection(def, "zz"), def)
  assert.equal(removeSection(def, "s1").sections.length, 3)
})

test("sections move between rows and swap inside a row", () => {
  const def = defaultDashboard()
  const toR2 = moveSection(def, "s1", "r2", "s3")
  assert.deepEqual(
    toR2.sections.map((s) => s.id),
    ["s2", "s1", "s3", "s4"],
  )
  assert.equal(rowOf(toR2, "s1"), "r2")
  const end = moveSection(def, "s1", "r2")
  assert.deepEqual(
    end.sections.map((s) => s.id),
    ["s2", "s3", "s4", "s1"],
  )
  const nextRow = moveSection(addRow(def), "s1", "r3")
  assert.deepEqual(
    nextRow.sections.map((s) => s.id),
    ["s2", "s3", "s4", "s1"],
  )
  const emptyTarget = moveSection(
    { ...def, sections: [def.sections[0] as DashboardDef["sections"][number]] },
    "s1",
    "r2",
  )
  assert.equal(emptyTarget.sections[0]?.row, "r2")
  assert.equal(moveSection(def, "zz", "r1"), def)
  assert.equal(moveSection(def, "s1", "zz"), def)
  assert.equal(moveSection(def, "s1", "r1", "s1"), def)

  const swapped = shiftSection(def, "s1", 1)
  assert.deepEqual(
    swapped.sections.map((s) => s.id),
    ["s2", "s1", "s3", "s4"],
  )
  assert.equal(shiftSection(def, "s1", -1), def)
  assert.equal(shiftSection(def, "s2", 1), def)
  assert.equal(shiftSection(def, "zz", 1), def)
})

test("dashboardLists holds the section ids of each row, and applyDashboardLists moves them back", () => {
  const def = defaultDashboard()
  const lists = dashboardLists(def)
  assert.deepEqual(
    Object.keys(lists),
    def.rows.map((r) => r.id),
  )
  assert.deepEqual(Object.values(lists).flat().sort(), def.sections.map((s) => s.id).sort())
  assert.deepEqual(applyDashboardLists(def, lists), def)
  const first = def.sections[0] as DashSection
  const moved = applyDashboardLists(def, {
    ...lists,
    [first.row]: (lists[first.row] ?? []).filter((id) => id !== first.id),
    r2: [first.id, ...(lists.r2 ?? [])],
  })
  assert.equal(moved.sections.find((s) => s.id === first.id)?.row, "r2")
  assert.equal(moved.sections.length, def.sections.length)
  const unknown = applyDashboardLists(def, { r1: ["nope"], r2: [] })
  assert.equal(unknown.sections.length, 0)
  assert.equal(applyDashboardLists(def, {}).sections.length, 0)
})
