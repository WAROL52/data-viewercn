import assert from "node:assert/strict"
import { test } from "node:test"
import { BoardView } from "./react-board.ts"
import { DataViewer, type DataViewerProps, h } from "./react-core.ts"
import { drag, fields, items, q, qa, render, setValue } from "./react-harness.test.ts"
import { defaultState, type ViewState } from "./state.ts"

const props = (extra: Partial<DataViewerProps> = {}): DataViewerProps => ({
  fields,
  data: items,
  state: { ...defaultState(), layout: "board" },
  today: "2026-03-10",
  layouts: { board: BoardView },
  ...extra,
})

test("cards sit in their columns, with the other fields", () => {
  const { container } = render(h(DataViewer, props()))
  assert.deepEqual(
    qa(container, ".dv-board-head h3").map((e) => e.textContent),
    ["To do", "doing", "done", "No value"],
  )
  assert.equal(qa(container, ".dv-card").length, 4)
  assert.equal(
    q(container, '.dv-cell-drop[data-column="todo"] .dv-card').textContent?.includes("Login page"),
    true,
  )
  assert.ok(container.querySelector(".dv-lane h4") === null)
  assert.equal(qa(container, ".dv-cell-drop > .dv-empty").length, 0)
  assert.ok(container.querySelector(".dv-card select") === null)
})

test("dropping a card or using its select reports a patch", () => {
  const patches: [unknown, Record<string, unknown>][] = []
  const { container } = render(
    h(
      DataViewer,
      props({
        state: { ...defaultState(), layout: "board", group: "team", fields: ["title"] },
        onItemChange: (i, p) => void patches.push([i.id, p]),
      }),
    ),
  )
  assert.deepEqual(
    qa(container, ".dv-lane h4").map((e) => e.textContent),
    ["a", "b", "No value"],
  )
  const card = q(container, '.dv-card[data-id="1"]')
  drag(card, "dragstart")
  drag(q(container, '.dv-lane:nth-of-type(2) .dv-cell-drop[data-column="doing"]'), "dragover")
  drag(q(container, '.dv-lane:nth-of-type(2) .dv-cell-drop[data-column="doing"]'), "drop", "1")
  assert.deepEqual(patches[0], [1, { status: "doing", team: "b" }])
  drag(q(container, ".dv-cell-drop"), "drop", "999")
  assert.equal(patches.length, 1)
  setValue(q(card, "select"), "done")
  assert.deepEqual(patches[1], [1, { status: "done", team: "a" }])
})

test("a custom card renderer replaces the default card", () => {
  const { container } = render(h(DataViewer, props({ renderers: { card: (i) => `card-${i.id}` } })))
  assert.equal(q(container, ".dv-card").textContent, "card-1")
})

test("without any select field the board has one column and no move select", () => {
  const f = { title: fields.title }
  const state: ViewState = { ...defaultState(), layout: "board" }
  const { container } = render(
    h(DataViewer, props({ fields: f, state, onItemChange: () => undefined })),
  )
  assert.equal(qa(container, ".dv-board-head h3").length, 1)
  assert.ok(container.querySelector(".dv-card select") === null)
  const colored = render(h(DataViewer, props({ state: { ...state, columns: "status" } })))
  assert.match(q(colored.container, ".dv-board-head h3").getAttribute("style") ?? "", /--dv-color/)
})
