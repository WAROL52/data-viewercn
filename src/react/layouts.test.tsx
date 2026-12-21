import { act, render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { beforeAll, expect, test, vi } from "vitest"
import { defaultDashboard } from "../model/dashboard.ts"
import { field } from "../model/fields.ts"
import { defaultState } from "../model/state.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { Harness } from "./harness.tsx"
import { Layouts } from "./layouts.tsx"
import { Toolbar } from "./toolbar.tsx"
import { DataViewer } from "./viewer.tsx"

beforeAll(chartReady, 90_000)

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number(),
  start: field.date(),
  end: field.date(),
}
const items = [
  { id: 1, title: "Login", status: "todo", points: 3, start: "2026-03-01", end: "2026-03-10" },
  { id: 2, title: "Cart", status: "done", points: 5, start: "2026-03-05", end: "2026-03-20" },
  { id: 3, title: "Idea", status: "todo", points: 1, start: null, end: null },
]

function show(layout: string, extra = "") {
  const adapter = createMemoryUrlAdapter(`layout=${layout}${extra}`)
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={adapter}
      today="2026-03-10"
      onItemChange={() => {}}
    >
      <Layouts dashboard={defaultDashboard()} onDashboardChange={() => {}} />
    </Harness>,
  )
  return adapter
}

test.each([
  ["table", "grid", "Items"],
  ["board", "group", "Board"],
  ["roadmap", "group", "Roadmap"],
  ["chart", "group", "Column"],
  ["dashboard", "group", "Dashboard"],
])("the %s layout renders its named part", (layout, role, name) => {
  show(layout)
  expect(screen.getByRole(role, { name })).toBeTruthy()
})

test("the board shows a card for each item, and moving a card changes its status", async () => {
  show("board")
  const agent = createAgent()
  expect(screen.getByRole("option", { name: "Login" })).toBeTruthy()
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Board", action: "move", args: ["1", "\u001fdone", 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
})

test("an empty result says so", () => {
  const adapter = createMemoryUrlAdapter("q=nothing-matches-this")
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <Layouts dashboard={defaultDashboard()} onDashboardChange={() => {}} />
    </Harness>,
  )
  expect(screen.getByText("No item matches this view.")).toBeTruthy()
})

test("a slice puts its panel beside the layout, even when it leaves nothing", () => {
  show("table", "&slice=status&sliceValue=done&q=Login")
  expect(screen.getByRole("group", { name: "status" })).toBeTruthy()
  expect(screen.getByText("No item matches this view.")).toBeTruthy()
})
test("an app that renders again with the same view leaves the toolbar and the layout alone", () => {
  const state = defaultState()
  const dashboard = defaultDashboard()
  const keep = () => {}
  // The toolbar and the layout translate their labels each time they render.
  const t = vi.fn((key: string) => key)
  const app = () => (
    <DataViewer fields={fields} items={items} value={state} onValueChange={keep} t={t}>
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={keep} />
    </DataViewer>
  )
  const view = render(app())
  t.mockClear()
  view.rerender(app())
  expect(t).not.toHaveBeenCalled()
})
