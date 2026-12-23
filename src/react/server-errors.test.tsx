/** What each layout and each block of a dashboard says when its server fails, and how it recovers. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { beforeAll, expect, test } from "vitest"
import { buildChartModel } from "../model/chart"
import type { DashboardDef } from "../model/dashboard"
import { runView, type ViewRequest, type ViewResponse } from "../model/engine"
import { field, type Item } from "../model/fields"
import { defaultState, type ViewState } from "../model/state"
import { chartReady } from "../test/chart-ready"
import { Layouts } from "./layouts"
import { useServerView } from "./use-server-view"
import { DataViewer } from "./viewer"

beforeAll(chartReady, 90_000)

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number(),
  start: field.date(),
}
const items: Item[] = [
  { id: 1, title: "Login", status: "todo", points: 3, start: "2026-03-01" },
  { id: 2, title: "Cart", status: "done", points: 5, start: "2026-03-05" },
]

/** Which requests the server refuses. */
let down: (request: ViewRequest) => boolean = () => false

async function load(request: ViewRequest): Promise<ViewResponse> {
  if (down(request)) throw new Error("500")
  const view = runView(items, fields, defaultState())
  const only = request.only
  const held = only ? view.items.filter((i) => i[only.field] === only.value) : view.items
  const answer: ViewResponse = { items: request.limit === 0 ? [] : held, total: held.length }
  if (request.columnsBy)
    answer.columns = ["todo", "done"].map((key) => ({ key, count: 1, aggregate: 1 }))
  if (request.chart) answer.chart = buildChartModel(view.items, fields, request.chart, {})
  if (request.within) answer.aggregate = held.length
  if (request.roadmap) answer.roadmap = { markers: [] }
  return answer
}

function show(initial: Partial<ViewState>, dashboard: DashboardDef = { sections: [], blocks: [] }) {
  function Served() {
    const [state, setState] = useState({ ...defaultState(), ...initial })
    const view = useServerView({ fields, state, load })
    return (
      <DataViewer
        aria-label="Issues"
        fields={fields}
        value={state}
        onValueChange={setState}
        result={view.result}
        pages={view.pages}
      >
        <Layouts dashboard={dashboard} onDashboardChange={() => {}} />
      </DataViewer>
    )
  }
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Served />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

test("a request the view no longer needs is aborted, and nothing is said of it", async () => {
  const signals: AbortSignal[] = []
  let set: (q: string) => void = () => {}
  const never = (_: ViewRequest, options: { signal: AbortSignal }) => {
    signals.push(options.signal)
    return new Promise<ViewResponse>((_, reject) =>
      options.signal.addEventListener("abort", () => reject(new Error("aborted"))),
    )
  }
  function Served() {
    const [q, setQ] = useState("first")
    set = setQ
    const state = { ...defaultState(), q }
    const view = useServerView({ fields, state, load: never })
    return (
      <DataViewer
        aria-label="Issues"
        fields={fields}
        value={state}
        onValueChange={() => {}}
        result={view.result}
        pages={view.pages}
      >
        <Layouts dashboard={{ sections: [], blocks: [] }} onDashboardChange={() => {}} />
      </DataViewer>
    )
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Served />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(signals).toHaveLength(1))
  act(() => set("second"))
  await waitFor(() => expect(signals).toHaveLength(2))
  expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
  expect(screen.queryByRole("alert") === null).toBe(true)
})

const gone = () => waitFor(() => expect(screen.queryByRole("alert") === null).toBe(true))

test.each(["table", "board", "roadmap", "chart"] as const)(
  "a %s its server fails to send says so, and comes back with Retry",
  async (layout) => {
    down = () => true
    const user = show({ layout })
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toContain("The items couldn't be loaded")
    // Not the message of a view with nothing in it: nothing is known of it.
    expect(screen.queryByText("No item matches this view.") === null).toBe(true)
    down = () => false
    await user.click(within(alert).getByRole("button", { name: "Retry" }))
    await gone()
  },
)

const block = (kind: "stat" | "table" | "board" | "chart", view = ""): DashboardDef => ({
  sections: [{ id: "s1", layout: "full", height: "m" }],
  blocks: [{ id: "b1", kind, title: "Block", section: "s1", slot: 0, view }],
})

test.each([
  ["stat", ""],
  ["table", ""],
  ["board", "layout=board"],
  ["chart", "layout=chart"],
] as const)("a %s block its server fails says so, and shows no number", async (kind, view) => {
  down = (request) => Boolean(request.within)
  const user = show({ layout: "dashboard" }, block(kind, view))
  const region = () => screen.getByRole("region", { name: "Block" })
  const alert = await waitFor(() => within(region()).getByRole("alert"))
  expect(region().querySelector(".dv-stat-value") === null).toBe(true)
  down = () => false
  await user.click(within(alert).getByRole("button", { name: "Retry" }))
  await gone()
})

test("a dashboard whose own numbers fail says so, its blocks still read", async () => {
  down = (request) => !request.within
  const user = show({ layout: "dashboard" }, block("stat"))
  const alert = await screen.findByRole("alert")
  await waitFor(() =>
    expect(screen.getByRole("region", { name: "Block" }).textContent).toContain("2"),
  )
  down = () => false
  await user.click(within(alert).getByRole("button", { name: "Retry" }))
  await gone()
})
