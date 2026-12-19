import assert from "node:assert/strict"
import { test } from "node:test"
import type { ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { clientCapabilities } from "../core/engine.ts"
import type { Item } from "../core/fields.ts"
import { defaultState, type ViewState } from "../core/state.ts"
import {
  ActionsMenu,
  CellValue,
  DataViewer,
  type DataViewerProps,
  EditableCell,
  formatAggregate,
  h,
  ItemLink,
  useViewer,
} from "./core.ts"
import {
  blur,
  byText,
  check,
  click,
  fields,
  items,
  press,
  q,
  qa,
  render,
  setValue,
  submit,
} from "./harness.test.ts"

const base = (extra: Partial<DataViewerProps> = {}): DataViewerProps => ({
  fields,
  data: items,
  state: defaultState(),
  today: "2026-03-10",
  layouts: { table: () => h("div", { className: "layout" }, "table-layout") },
  ...extra,
})

test("SSR: the viewer renders links and a GET form without any JavaScript", () => {
  const html = renderToString(
    h(
      DataViewer,
      base({ basePath: "/ssr", state: { ...defaultState(), q: "status:todo", group: "team" } }),
    ),
  )
  assert.match(html, /table-layout/)
  assert.match(html, /href="\/ssr\?layout=board&amp;q=status%3Atodo&amp;group=team"/)
  assert.match(html, /<form [^>]*action="\/ssr" method="get"/)
  assert.match(html, /name="q"/)
  assert.match(html, /4 items|1 items/)
})

test("useViewer fails outside a viewer", () => {
  assert.throws(() => renderToString(h(() => useViewer())), /inside <DataViewer>/)
})

test("links update the state in place when the viewer is interactive", () => {
  const seen: ViewState[] = []
  const { container } = render(h(DataViewer, base({ onStateChange: (s) => void seen.push(s) })))
  const board = byText(container, "a.dv-layout", "Board")
  const event = click(board)
  assert.equal(event.defaultPrevented, true)
  assert.equal(seen[0]?.layout, "board")
  const modified = click(board, { ctrlKey: true })
  assert.equal(modified.defaultPrevented, false)
  assert.equal(seen.length, 1)
})

test("without onStateChange links stay plain", () => {
  const { container } = render(h(DataViewer, base()))
  assert.equal(click(byText(container, "a.dv-layout", "Board")).defaultPrevented, false)
})

test("the search form applies the query, chips remove one filter, clear removes all", () => {
  const seen: ViewState[] = []
  const state = { ...defaultState(), q: 'status:todo -team:b "two words"' }
  const { container } = render(
    h(DataViewer, base({ state, onStateChange: (s) => void seen.push(s) })),
  )
  assert.equal(qa(container, ".dv-chip").length, 3)
  click(q(qa(container, ".dv-chip")[1] as HTMLElement, "a"))
  assert.equal(seen[0]?.q, 'status:todo "two words"')
  click(q(container, ".dv-clear"))
  assert.equal(seen[1]?.q, "")
  setValue(q(container, 'input[name="q"]'), "docs")
  const ev = submit(q(container, "form"))
  assert.equal(ev.defaultPrevented, true)
  assert.equal(seen[2]?.q, "docs")
})

test("selects apply at once, with sort, group, slice, aggregate and capabilities", () => {
  const seen: ViewState[] = []
  const state: ViewState = {
    ...defaultState(),
    slice: "status",
    sliceValue: "todo",
    layout: "board",
  }
  const { container } = render(
    h(
      DataViewer,
      base({
        state,
        onStateChange: (s) => void seen.push(s),
        capabilities: { ...clientCapabilities, maxSortFields: 2 },
      }),
    ),
  )
  assert.equal(qa(container, 'select[name="sort"]').length, 2)
  setValue(qa(container, 'select[name="sort"]')[0] as HTMLElement, "points:desc")
  assert.deepEqual(seen[0]?.sort, [{ field: "points", dir: "desc" }])
  assert.equal(seen[0]?.sliceValue, "todo")
  setValue(q(container, 'select[name="group"]'), "team")
  assert.equal(seen[1]?.group, "team")
  setValue(q(container, 'select[name="columns"]'), "team")
  assert.equal(seen[2]?.columns, "team")
  setValue(q(container, 'select[name="slice"]'), "team")
  assert.equal(seen[3]?.slice, "team")
  assert.equal(seen[3]?.sliceValue, undefined)
  setValue(q(container, 'select[name="agg"]'), "sum:points")
  assert.deepEqual(seen[4]?.aggregate, { op: "sum", field: "points" })
  setValue(q(container, 'input[name="q"]'), "x")
  assert.equal(seen.length, 5)
})

test("limited capabilities hide grouping and aggregates", () => {
  const { container } = render(
    h(
      DataViewer,
      base({
        onStateChange: () => undefined,
        capabilities: { maxSortFields: 1, aggregates: ["count"], group: false },
      }),
    ),
  )
  assert.ok(container.querySelector('select[name="group"]') === null)
  assert.ok(container.querySelector('select[name="slice"]') === null)
  assert.ok(container.querySelector('select[name="agg"]') === null)
})

test("the slice panel lists values with counts and can show empty ones", () => {
  const seen: ViewState[] = []
  const state: ViewState = { ...defaultState(), slice: "status" }
  const { container } = render(
    h(DataViewer, base({ state, onStateChange: (s) => void seen.push(s) })),
  )
  const panel = q(container, ".dv-slice")
  assert.equal(qa(panel, "li").length, 4)
  click(q(byText(panel, "li", "To do"), "a"))
  assert.equal(seen[0]?.sliceValue, "todo")
  check(q(panel, 'input[type="checkbox"]'))
  assert.equal(qa(container, ".dv-slice li").length, 4)
  const none = render(h(DataViewer, base({ slicePanel: false, state })))
  assert.ok(none.container.querySelector(".dv-slice") === null)
  const noSlice = render(h(DataViewer, base()))
  assert.ok(noSlice.container.querySelector(".dv-slice") === null)
})

/** A layout that shows one item through the given component, for cell tests. */
const cellsLayout =
  (keys: string[], Cell: typeof CellValue | typeof EditableCell, row = 0) =>
  (): ReactElement => {
    const ctx = useViewer()
    return h(
      "div",
      null,
      ...keys.map((k) =>
        h(
          "p",
          { key: k, className: `c-${k}` },
          h(Cell, { field: k, item: ctx.result.items[row] as Item }),
        ),
      ),
    )
  }

test("cells show values by type and use custom renderers", () => {
  const layout = cellsLayout(
    ["title", "status", "points", "start", "done", "team", "ghost"],
    CellValue,
  )
  const { container } = render(
    h(
      DataViewer,
      base({
        layouts: { table: layout },
        renderers: { cell: { title: (v) => `T:${String(v)}`, boolean: () => "BOOL" } },
      }),
    ),
  )
  assert.equal(q(container, ".c-title").textContent, "T:Login page")
  assert.equal(q(container, ".c-status").textContent, "To do")
  assert.match(q(container, ".c-status .dv-cell").getAttribute("style") ?? "", /--dv-color/)
  assert.equal(q(container, ".c-points").textContent, "3")
  assert.equal(q(container, ".c-start").textContent, "Mar 1, 2026")
  assert.equal(q(container, ".c-done").textContent, "BOOL")
  assert.equal(q(container, ".c-team").getAttribute("class"), "c-team")
  assert.equal(q(container, ".c-ghost").textContent, "No value")
  const plain = render(
    h(DataViewer, base({ layouts: { table: cellsLayout(["done"], CellValue, 2) } })),
  )
  assert.equal(plain.container.querySelector(".c-done")?.textContent, "✓")
  const no = render(
    h(DataViewer, base({ layouts: { table: cellsLayout(["done"], CellValue, 0) } })),
  )
  assert.equal(no.container.querySelector(".c-done")?.textContent, "✗")
})

test("cells edit inline by field type and report patches", () => {
  const changes: Record<string, unknown>[] = []
  const layout = cellsLayout(["title", "status", "points", "start", "done"], EditableCell)
  const { container } = render(
    h(
      DataViewer,
      base({ layouts: { table: layout }, onItemChange: (_i, p) => void changes.push(p) }),
    ),
  )
  click(q(q(container, ".c-title"), "button"))
  const input = q(container, ".c-title input")
  setValue(input, "Renamed")
  press(input, "Enter")
  blur(input)
  click(q(q(container, ".c-title"), "button"))
  press(q(container, ".c-title input"), "Escape")
  assert.deepEqual(changes[0], { title: "Renamed" })
  click(q(q(container, ".c-points"), "button"))
  setValue(q(container, ".c-points input"), "")
  blur(q(container, ".c-points input"))
  assert.deepEqual(changes.at(-1), { points: null })
  click(q(q(container, ".c-points"), "button"))
  setValue(q(container, ".c-points input"), "7")
  blur(q(container, ".c-points input"))
  assert.deepEqual(changes.at(-1), { points: 7 })
  setValue(q(container, ".c-status select"), "done")
  assert.deepEqual(changes.at(-1), { status: "done" })
  setValue(q(container, ".c-status select"), "")
  assert.deepEqual(changes.at(-1), { status: null })
  check(q(container, ".c-done input"))
  assert.deepEqual(changes.at(-1), { done: true })
  click(q(q(container, ".c-start"), "button"))
  assert.equal(q(container, ".c-start input").getAttribute("type"), "date")
  const readOnly = render(h(DataViewer, base({ layouts: { table: layout } })))
  assert.ok(readOnly.container.querySelector(".c-title button") === null)
  const locked = render(
    h(
      DataViewer,
      base({
        fields: { ...fields, title: { ...fields.title, editable: false } },
        layouts: { table: cellsLayout(["title"], EditableCell) },
        onItemChange: () => undefined,
      }),
    ),
  )
  assert.ok(locked.container.querySelector(".c-title button") === null)
})

test("the item link opens the detail, or calls onOpen in mode none", () => {
  const states: ViewState[] = []
  const opened: Item[] = []
  const layout = () => h(ItemLink, { item: items[0] as Item }, "open")
  const sheet = render(
    h(
      DataViewer,
      base({
        layouts: { table: layout },
        onStateChange: (s) => void states.push(s),
        detail: { mode: "sheet", onOpen: (i) => void opened.push(i) },
      }),
    ),
  )
  click(q(sheet.container, "a[data-item]"))
  assert.equal(states[0]?.item, "1")
  assert.equal(opened.length, 1)
  assert.equal(click(q(sheet.container, "a[data-item]"), { metaKey: true }).defaultPrevented, false)
  const none = render(
    h(
      DataViewer,
      base({
        layouts: { table: layout },
        detail: { mode: "none", onOpen: (i) => void opened.push(i) },
      }),
    ),
  )
  click(q(none.container, "a[data-item]"))
  assert.equal(opened.length, 2)
  const plain = render(h(DataViewer, base({ layouts: { table: layout } })))
  assert.equal(click(q(plain.container, "a[data-item]")).defaultPrevented, false)
  const defaults = render(
    h(DataViewer, base({ layouts: { table: layout }, onStateChange: (s) => void states.push(s) })),
  )
  click(q(defaults.container, "a[data-item]"))
  assert.equal(states.length, 2)
  const bare = render(h(DataViewer, base({ layouts: { table: layout }, detail: { mode: "none" } })))
  click(q(bare.container, "a[data-item]"))
})

test("the actions menu lists visible actions and calls onSelect", () => {
  const picked: string[] = []
  const layout = () => h(ActionsMenu, { item: items[0] as Item })
  const actions = [
    { id: "a", label: "Archive", group: "g", onSelect: (i: Item) => void picked.push(`a${i.id}`) },
    { id: "b", label: "Hidden", visible: () => false, onSelect: () => undefined },
    {
      id: "c",
      label: "Delete",
      danger: true,
      disabled: () => true,
      icon: "x",
      onSelect: () => undefined,
    },
  ]
  const { container } = render(h(DataViewer, base({ layouts: { table: layout }, actions })))
  assert.equal(qa(container, '[role="menuitem"]').length, 2)
  click(byText(container, "button", "Archive"))
  assert.deepEqual(picked, ["a1"])
  assert.equal((byText(container, "button", "Delete") as HTMLButtonElement).disabled, true)
  const none = render(h(DataViewer, base({ layouts: { table: layout } })))
  assert.ok(none.container.querySelector("details") === null)
})

test("the detail panel shows the item, navigates and closes", () => {
  const states: ViewState[] = []
  const state: ViewState = { ...defaultState(), item: "2" }
  const { container } = render(
    h(
      DataViewer,
      base({ state, onStateChange: (s) => void states.push(s), onItemChange: () => undefined }),
    ),
  )
  const dialog = q(container, '[role="dialog"]')
  assert.equal(dialog.getAttribute("aria-label"), "Cart bug")
  assert.equal(dialog.getAttribute("data-side"), "right")
  assert.equal(dialog.getAttribute("aria-modal"), null)
  assert.equal(qa(dialog, "dt").length, 7)
  click(byText(dialog, "a", "Next item"))
  assert.equal(states[0]?.item, "3")
  click(byText(dialog, "a", "Previous item"))
  assert.equal(states[1]?.item, "1")
  click(byText(dialog, "a", "×"))
  assert.equal(states[2]?.item, undefined)
  press(dialog, "Escape")
  press(dialog, "a")
  assert.equal(states.length, 4)
  const first = render(
    h(
      DataViewer,
      base({
        state: { ...defaultState(), item: "1" },
        detail: { mode: "dialog", side: "left", render: (i) => `custom ${i.id}` },
      }),
    ),
  )
  assert.equal(q(first.container, '[role="dialog"]').getAttribute("aria-modal"), "true")
  assert.equal(q(first.container, '[role="dialog"]').getAttribute("data-side"), "left")
  assert.match(q(first.container, ".dv-detail-body").textContent ?? "", /custom 1/)
  assert.equal(first.container.querySelector("a[href]:not(.dv-layout)")?.textContent, "Next item")
  const last = render(h(DataViewer, base({ state: { ...defaultState(), item: "4" } })))
  assert.equal(qa(last.container, ".dv-detail header a").length, 2)
  const missing = render(h(DataViewer, base({ state: { ...defaultState(), item: "99" } })))
  assert.ok(missing.container.querySelector('[role="dialog"]') === null)
  const none = render(
    h(DataViewer, base({ state: { ...defaultState(), item: "1" }, detail: { mode: "none" } })),
  )
  assert.ok(none.container.querySelector('[role="dialog"]') === null)
  const noFields = render(
    h(DataViewer, base({ fields: {}, data: [{ id: 5 }], state: { ...defaultState(), item: "5" } })),
  )
  assert.equal(q(noFields.container, '[role="dialog"]').getAttribute("aria-label"), "5")
  const blank = render(
    h(DataViewer, base({ data: [{ id: 6, title: "" }], state: { ...defaultState(), item: "6" } })),
  )
  assert.equal(q(blank.container, '[role="dialog"]').getAttribute("aria-label"), "6")
})

test("server mode uses the given result, and a missing layout renders nothing", () => {
  const result = {
    items: [items[1] as Item],
    filtered: [items[1] as Item],
    groups: null,
    total: 40,
  }
  const { container } = render(
    h(DataViewer, base({ data: undefined, result, state: { ...defaultState(), layout: "chart" } })),
  )
  assert.match(q(container, ".dv-total").textContent ?? "", /40 items/)
  assert.ok(container.querySelector(".layout") === null)
  const empty = render(h(DataViewer, base({ data: undefined })))
  assert.match(q(empty.container, ".dv-total").textContent ?? "", /0 items/)
  assert.equal(q(empty.container, ".dv-root").getAttribute("data-layout"), "table")
  const custom = render(
    h(
      DataViewer,
      base({
        className: "mine",
        locale: "fr",
        t: (k) => (k === "layout.table" ? "T!" : undefined),
      }),
    ),
  )
  assert.equal(q(custom.container, ".mine").tagName, "SECTION")
  assert.equal(byText(custom.container, "a", "T!").tagName, "A")
})

test("formatAggregate formats numbers, dates and gaps", () => {
  const seen: string[] = []
  const layout = () => {
    const ctx = useViewer()
    seen.push(
      formatAggregate(ctx, 1234.5),
      formatAggregate(ctx, "2026-03-04"),
      formatAggregate(ctx, null),
    )
    return null
  }
  render(h(DataViewer, base({ layouts: { table: layout } })))
  assert.deepEqual(seen, ["1,234.5", "Mar 4, 2026", "–"])
})

test("a read-only viewer lets the form submit natively", () => {
  const { container } = render(h(DataViewer, base()))
  assert.equal(submit(q(container, "form")).defaultPrevented, false)
})

test("the toolbar reflects the sort and aggregate of the state, and today defaults", () => {
  const state: ViewState = {
    ...defaultState(),
    sort: [{ field: "points", dir: "asc" }],
    aggregate: { op: "sum", field: "points" },
  }
  const { container } = render(h(DataViewer, { ...base({ state }), today: undefined }))
  assert.equal((qa(container, 'select[name="sort"]')[0] as HTMLSelectElement).value, "points:asc")
  assert.equal((q(container, 'select[name="agg"]') as HTMLSelectElement).value, "sum:points")
})
