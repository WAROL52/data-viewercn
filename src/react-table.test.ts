import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToString } from "react-dom/server"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import { byText, click, fields, items, q, qa, render } from "./react-harness.test.ts"
import { nextSort, TableView } from "./react-table.ts"
import { defaultState, type ViewState } from "./state.ts"

const props = (extra: Partial<DataViewerProps> = {}): DataViewerProps => ({
  fields,
  data: items,
  state: defaultState(),
  today: "2026-03-10",
  layouts: { table: TableView },
  ...extra,
})

test("nextSort cycles ascending, descending, off", () => {
  assert.deepEqual(nextSort([], "a"), [{ field: "a", dir: "asc" }])
  assert.deepEqual(nextSort([{ field: "b", dir: "asc" }], "a"), [{ field: "a", dir: "asc" }])
  assert.deepEqual(nextSort([{ field: "a", dir: "asc" }], "a"), [{ field: "a", dir: "desc" }])
  assert.deepEqual(nextSort([{ field: "a", dir: "desc" }], "a"), [])
})

test("SSR: the table renders rows and sort links", () => {
  const html = renderToString(h(DataViewer, props({ basePath: "/t" })))
  assert.match(html, /Login page/)
  assert.match(html, /href="\/t\?sort=title%3Aasc"/)
  assert.equal((html.match(/<tr/g) ?? []).length, 5)
})

test("headers sort, show the order, and rows open the detail", () => {
  const seen: ViewState[] = []
  const state: ViewState = { ...defaultState(), sort: [{ field: "title", dir: "asc" }] }
  const { container } = render(
    h(DataViewer, props({ state, onStateChange: (s) => void seen.push(s) })),
  )
  assert.equal(byText(container, "th", "Title").getAttribute("aria-sort"), "ascending")
  assert.equal(byText(container, "th", "Status").getAttribute("aria-sort"), "none")
  click(q(byText(container, "th", "Title"), "a"))
  assert.deepEqual(seen[0]?.sort, [{ field: "title", dir: "desc" }])
  click(q(q(container, "tr[data-id]"), "a[data-item]"))
  assert.equal(seen[1]?.item, "2")
  const desc = render(
    h(DataViewer, props({ state: { ...defaultState(), sort: [{ field: "title", dir: "desc" }] } })),
  )
  assert.match(byText(desc.container, "th", "Title").textContent ?? "", /▼/)
})

test("groups show a header with count and aggregate, and the table can pick fields and actions", () => {
  const state: ViewState = {
    ...defaultState(),
    group: "status",
    fields: ["title", "points"],
    aggregate: { op: "sum", field: "points" },
  }
  const { container } = render(
    h(DataViewer, props({ state, actions: [{ id: "x", label: "Do", onSelect: () => undefined }] })),
  )
  const headers = qa(container, "tr.dv-group").map((r) => r.textContent)
  assert.match(headers[0] ?? "", /To do · 1 items · Sum: 3/)
  assert.match(headers[3] ?? "", /No value · 1 items · Sum: –/)
  assert.equal(qa(container, "thead th").length, 3)
  assert.equal(qa(container, "details").length, 4)
  const counted = render(h(DataViewer, props({ state: { ...defaultState(), group: "team" } })))
  assert.doesNotMatch(counted.container.querySelector("tr.dv-group")?.textContent ?? "", /Sum/)
})

test("an empty result says so", () => {
  const { container } = render(
    h(DataViewer, props({ state: { ...defaultState(), q: "title:zzz" } })),
  )
  assert.match(q(container, ".dv-empty").textContent ?? "", /No item matches/)
})
