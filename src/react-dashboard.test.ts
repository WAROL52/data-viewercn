import assert from "node:assert/strict"
import { test } from "node:test"
import { type ReactElement, useState } from "react"
import { type DashboardDef, defaultDashboard } from "./dashboard.ts"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import { DashboardView } from "./react-dashboard.ts"
import {
  byText,
  check,
  click,
  drag,
  fields,
  items,
  q,
  qa,
  render,
  setValue,
} from "./react-harness.test.ts"
import { defaultState } from "./state.ts"

const base: DataViewerProps = {
  fields,
  data: items,
  state: { ...defaultState(), layout: "dashboard" },
  today: "2026-03-10",
  layouts: { dashboard: DashboardView },
}

/** A viewer that keeps the dashboard definition in state, like an app with a ViewStore would. */
function Host(props: { initial?: DashboardDef; log?: DashboardDef[] }): ReactElement {
  const [def, setDef] = useState<DashboardDef>(props.initial ?? defaultDashboard())
  return h(DataViewer, {
    ...base,
    dashboard: def,
    onDashboardChange: (d: DashboardDef) => {
      props.log?.push(d)
      setDef(d)
    },
  })
}
const edit = (container: HTMLElement): void => void click(q(container, ".dv-dashboard-bar button"))
const tool = (container: HTMLElement, id: string, label: string): HTMLElement =>
  q(q(container, `.dv-section[data-id="${id}"]`), `button[aria-label="${label}"]`)

test("read-only: the default dashboard shows its four sections with their data", () => {
  const { container } = render(h(DataViewer, base))
  assert.equal(qa(container, ".dv-section").length, 4)
  assert.ok(container.querySelector(".dv-dashboard-bar") === null)
  assert.match(q(container, '.dv-section[data-kind="stat"]').textContent ?? "", /4/)
  assert.ok(container.querySelector('.dv-section[data-kind="chart"] svg') !== null)
  assert.equal(qa(container, '.dv-section[data-kind="table"] tbody tr').length, 4)
  assert.equal(
    q(container, '.dv-section[data-id="s2"]').getAttribute("style")?.includes("span 8"),
    true,
  )
  assert.ok(container.querySelector(".dv-rows-panel") === null)
})

test("editing: toggle, rows and sections can be added, moved and removed", () => {
  const log: DashboardDef[] = []
  const { container } = render(h(Host, { log }))
  edit(container)
  assert.equal(qa(container, ".dv-row-controls").length, 2)
  click(byText(container, ".dv-dashboard-bar button", "Add row"))
  assert.equal(log.at(-1)?.rows.length, 3)
  setValue(q(container, '.dv-row-controls:nth-child(3) select[aria-label="Add section"]'), "text")
  assert.equal(log.at(-1)?.sections.at(-1)?.kind, "text")
  assert.ok(container.querySelector('.dv-section[data-kind="text"]') !== null)
  setValue(q(container, '.dv-row-controls select[aria-label="Columns in this row"]'), "2")
  assert.equal(log.at(-1)?.rows[0]?.cols, 2)
  setValue(q(container, '.dv-row-controls select[aria-label="Height"]'), "l")
  assert.equal(log.at(-1)?.rows[0]?.height, "l")
  click(q(container, '.dv-row-controls button[aria-label="Move row down"]'))
  assert.equal(log.at(-1)?.rows[0]?.id, "r2")
  click(q(container, '.dv-row-controls button[aria-label="Move row up"]'))
  click(q(container, '.dv-row-controls:nth-child(3) button[aria-label="Delete row"]'))
  assert.equal(log.at(-1)?.rows.length, 2)
  assert.ok(container.querySelector('.dv-section[data-kind="text"]') !== null)
  edit(container)
  assert.ok(container.querySelector(".dv-rows-panel") === null)
})

test("editing: section tools reorder, merge, duplicate and delete", () => {
  const log: DashboardDef[] = []
  const { container } = render(h(Host, { log }))
  edit(container)
  click(tool(container, "s1", "Move later"))
  assert.deepEqual(
    log
      .at(-1)
      ?.sections.map((s) => s.id)
      .slice(0, 2),
    ["s2", "s1"],
  )
  click(tool(container, "s1", "Move earlier"))
  click(tool(container, "s1", "Columns merged +"))
  assert.equal(log.at(-1)?.sections.find((s) => s.id === "s1")?.span, 2)
  click(tool(container, "s1", "Columns merged −"))
  click(tool(container, "s1", "Rows merged +"))
  assert.equal(log.at(-1)?.sections.find((s) => s.id === "s1")?.rowSpan, 2)
  click(tool(container, "s1", "Rows merged −"))
  click(tool(container, "s1", "Duplicate"))
  assert.equal(qa(container, ".dv-section").length, 5)
  click(tool(container, "s1", "Delete"))
  assert.equal(qa(container, ".dv-section").length, 4)
})

test("editing: drag and drop moves a section to another section's row or an empty row", () => {
  const log: DashboardDef[] = []
  const { container } = render(h(Host, { log }))
  edit(container)
  drag(q(container, '.dv-section[data-id="s1"]'), "dragstart")
  drag(q(container, '.dv-section[data-id="s3"]'), "dragover")
  drag(q(container, '.dv-section[data-id="s3"]'), "drop", "s1")
  assert.equal(log.at(-1)?.sections.find((s) => s.id === "s1")?.row, "r2")
  click(byText(container, ".dv-dashboard-bar button", "Add row"))
  drag(q(container, ".dv-empty-row"), "dragover")
  drag(q(container, ".dv-empty-row"), "drop", "s2")
  assert.equal(log.at(-1)?.sections.find((s) => s.id === "s2")?.row, "r3")
})

test("editing: the section panel changes title, filter and kind-specific options", () => {
  const log: DashboardDef[] = []
  const { container } = render(h(Host, { log }))
  edit(container)
  click(tool(container, "s2", "Edit By status"))
  click(tool(container, "s2", "Edit By status"))
  click(tool(container, "s1", "Edit Items"))
  const stat = q(container, '.dv-section[data-id="s1"]')
  const inputs = qa(stat, '.dv-section-config input[type="text"]')
  setValue(inputs[0] as HTMLElement, "Total")
  assert.equal(log.at(-1)?.sections[0]?.title, "Total")
  setValue(inputs[1] as HTMLElement, "team:a")
  assert.equal(q(container, '.dv-section[data-id="s1"] .dv-stat-card strong').textContent, "2")
  setValue(q(stat, 'select[name="stat"]'), "sum:points")
  assert.equal(q(container, '.dv-section[data-id="s1"] .dv-stat-card strong').textContent, "4")
  setValue(q(q(container, '.dv-section[data-id="s1"]'), 'select[name="kind"]'), "table")
  setValue(q(q(container, '.dv-section[data-id="s1"]'), 'select[name="limit"]'), "3")
  assert.equal(log.at(-1)?.sections[0]?.table?.limit, 3)
  setValue(q(q(container, '.dv-section[data-id="s1"]'), 'select[name="kind"]'), "text")
  setValue(q(container, ".dv-section-config textarea"), "hello")
  assert.equal(q(container, '.dv-section[data-id="s1"] .dv-text').textContent, "hello")
  setValue(q(q(container, '.dv-section[data-id="s1"]'), 'select[name="kind"]'), "chart")
  check(q(q(container, '.dv-section[data-id="s1"]'), 'input[name="cflags"][value="legend"]'))
  assert.ok(log.at(-1)?.sections[0]?.chart?.flags?.includes("legend"))
  assert.ok(container.querySelector('.dv-section[data-id="s1"] svg') !== null)
  setValue(q(q(container, '.dv-section[data-id="s1"]'), 'select[name="kind"]'), "stat")
  assert.ok(container.querySelector('.dv-section[data-id="s1"] .dv-stat-card') !== null)
})

test("a section table can list chosen fields and a text section hides the filter", () => {
  const def: DashboardDef = {
    rows: [{ id: "r1", cols: 1, height: "s" }],
    sections: [
      { id: "s4", kind: "table", title: "Bare", row: "r1", span: 1, rowSpan: 1, q: "" },
      {
        id: "s5",
        kind: "stat",
        title: "Labelled",
        row: "r1",
        span: 1,
        rowSpan: 1,
        q: "",
        stat: { aggregate: { op: "count" }, label: "things" },
      },
      {
        id: "s1",
        kind: "table",
        title: "T",
        row: "r1",
        span: 1,
        rowSpan: 1,
        q: "",
        table: { fields: ["title", "points"], limit: 2 },
      },
      { id: "s2", kind: "text", title: "N", row: "r1", span: 1, rowSpan: 1, q: "" },
      { id: "s3", kind: "stat", title: "S", row: "r1", span: 1, rowSpan: 1, q: "" },
    ],
  }
  const { container } = render(h(Host, { initial: def }))
  assert.match(q(container, '.dv-section[data-id="s5"]').textContent ?? "", /things/)
  assert.equal(qa(container, '.dv-section[data-id="s4"] thead th').length, 3)
  assert.equal(qa(container, '.dv-section[data-id="s1"] tbody tr').length, 2)
  assert.equal(qa(container, '.dv-section[data-id="s1"] th').length, 2)
  assert.equal(q(container, '.dv-section[data-id="s2"] .dv-text').textContent, "")
  assert.equal(q(container, '.dv-section[data-id="s3"] .dv-stat-card strong').textContent, "4")
  edit(container)
  click(tool(container, "s2", "Edit N"))
  assert.equal(qa(container, '.dv-section[data-id="s2"] input[type="text"]').length, 1)
  click(tool(container, "s3", "Edit S"))
  assert.equal(
    (q(container, '.dv-section[data-id="s3"] select[name="stat"]') as HTMLSelectElement).value,
    "count",
  )
  setValue(q(container, '.dv-section[data-id="s3"] select[name="stat"]'), "sum:points")
  setValue(q(container, '.dv-section[data-id="s3"] select[name="stat"]'), "count")
  click(tool(container, "s4", "Edit Bare"))
  assert.equal(
    (q(container, '.dv-section[data-id="s4"] select[name="limit"]') as HTMLSelectElement).value,
    "6",
  )
  setValue(q(container, '.dv-section[data-id="s4"] select[name="limit"]'), "10")
  const kind = (id: string, v: string) =>
    setValue(q(container, `.dv-section[data-id="${id}"] select[name="kind"]`), v)
  click(tool(container, "s1", "Edit T"))
  kind("s1", "chart")
  kind("s1", "table")
  kind("s1", "chart")
  assert.ok(container.querySelector('.dv-section[data-id="s1"] svg') !== null)
})
