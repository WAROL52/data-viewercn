import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test, vi } from "vitest"
import { buildChartModel } from "../model/chart"
import type { DashboardDef } from "../model/dashboard"
import { runView, toRequest, type ViewRequest, type ViewResponse } from "../model/engine"
import { field, type Item } from "../model/fields"
import { defaultState, type ViewState } from "../model/state"
import { DashboardView } from "./dashboard"
import { PageStatus } from "./page-status"
import { SlicePanel } from "./slice-panel"
import { useServerView } from "./use-server-view"
import { ViewBody } from "./view-body"
import { DataViewer } from "./viewer"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
}
const items: Item[] = Array.from({ length: 90 }, (_, i) => ({
  id: i + 1,
  title: `Issue ${i + 1}`,
  status: i < 70 ? "todo" : "done",
}))

const asked: ViewRequest[] = []
let failing = false
let brokenColumns = false
/** Holds back the answer for this column until it is opened. */
let gate: { column: string; open: Promise<void> } | undefined

/** The ends of the columns watched, and what says one is in view. */
const watched: (() => void)[] = []
class Watcher {
  constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
  observe(element: Element) {
    // The cards a column already has are all in view here: these tests are of what is read.
    if (element.matches('[data-slot="dv-reveal"]')) return this.seen([{ isIntersecting: true }])
    watched.push(() => this.seen([{ isIntersecting: true }]))
    this.seen([{ isIntersecting: false }])
  }
  disconnect() {}
}
vi.stubGlobal("IntersectionObserver", Watcher)

/** A server made of the browser's engine: pages of items, numbers over all of them. */
async function load(request: ViewRequest): Promise<ViewResponse> {
  asked.push(request)
  if (failing || (brokenColumns && request.only)) throw new Error("down")
  const part = request.only?.value ?? (request.chart ? "chart" : undefined)
  if (gate && part === gate.column) await gate.open
  const state = {
    ...defaultState(),
    q: [request.within?.q, request.q].filter(Boolean).join(" "),
    ...(request.group ? { group: request.group } : {}),
  }
  const view = runView(items, fields, state)
  const sorted = view.groups ? view.groups.flatMap((g) => g.items) : view.items
  const only = request.only
  const held = only ? sorted.filter((i) => i[only.field] === only.value) : sorted
  const from = Number(request.cursor ?? 0)
  const to = from + (request.limit ?? 30)
  const answer: ViewResponse = {
    items: held.slice(from, to),
    total: held.length,
    ...(request.limit !== 0 && to < held.length ? { next: String(to) } : {}),
  }
  if (request.itemsOnly) return answer
  const counts = (key: string) =>
    (runView(sorted, fields, { ...defaultState(), group: key }).groups ?? []).map((g) => ({
      key: g.key,
      count: g.items.length,
      aggregate: g.items.length,
    }))
  // As a server does for a list, which it can't group by.
  if (request.group && request.group !== "title")
    answer.groups = counts(request.group).map((group) => ({
      ...group,
      spread: { field: "status", counts: [{ value: group.key, count: group.count }] },
    }))
  if (request.columnsBy) answer.columns = counts(request.columnsBy)
  if (request.chart)
    answer.chart = buildChartModel(view.items, fields, request.chart, {
      ...(request.locale ? { locale: request.locale } : {}),
    })
  if (request.within) answer.aggregate = held.length
  if (request.sliceBy)
    answer.slices = [
      { value: "todo", count: 70 },
      { value: "done", count: 20 },
    ]
  return answer
}

function Served({ initial }: { initial: ViewState }) {
  const [state, setState] = useState(initial)
  const view = useServerView({ fields, state, load, limit: 30, queryKey: ["test"] })
  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      value={state}
      onValueChange={setState}
      result={view.result}
      pages={view.pages}
    >
      <SlicePanel />
      <ViewBody />
      <button type="button" onClick={() => setState({ ...state, q: "nothing-here" })}>
        filter it all out
      </button>
      <button type="button" onClick={() => setState({ ...state, layout: "chart" })}>
        chart
      </button>
      <button type="button" onClick={view.refresh}>
        refresh
      </button>
    </DataViewer>
  )
}

function serve(more: Partial<ViewState> = {}) {
  asked.length = 0
  failing = false
  brokenColumns = false
  watched.length = 0
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Served initial={{ ...defaultState(), ...more }} />
    </QueryClientProvider>,
  )
}

const status = () => screen.getByRole("status").textContent
/** Waits for the status, with time to spare: rendering these rows is slow under coverage. */
const shows = (text: string) => waitFor(() => expect(status()).toBe(text), { timeout: 10_000 })

test("pages are asked for as the table needs them, up to the last", async () => {
  const user = userEvent.setup()
  serve()
  expect(status()).toBe("Loading…")
  // jsdom doesn't measure: the first 50 rows are rendered. The end of the first page is among
  // them, which asks for the second; the end of that one is not.
  await shows("60 of 90 items loaded")
  expect(asked.map((r) => r.cursor)).toEqual([undefined, "30"])
  await user.click(screen.getByRole("button", { name: "Load more" }))
  await shows("90 of 90 items loaded")
  expect(asked[0]).toEqual({ ...toRequest(defaultState()), limit: 30 })
  expect(screen.queryByRole("button", { name: "Load more" }) === null).toBe(true)
})

const counts = () =>
  [...document.querySelectorAll(".dv-column-head [data-slot=badge]")].map((b) => b.textContent)
const cards = () =>
  [...document.querySelectorAll(".dv-column")].map(
    (column) => column.querySelectorAll("strong").length,
  )

test("a board reads each column on its own, and counts all of their cards", async () => {
  const user = userEvent.setup()
  serve({ layout: "board" })
  await shows("50 of 90 items loaded")
  expect(counts()).toEqual(["70", "20"])
  await waitFor(() => expect(cards()).toEqual([30, 20]))
  expect(asked[0]).toMatchObject({ columnsBy: "status", limit: 0 })
  expect(asked.slice(1).map((r) => [r.only?.value, r.itemsOnly])).toEqual([
    ["todo", true],
    ["done", true],
  ])
  // Only the column with more has an end to reach, or to press.
  expect(screen.queryByRole("button", { name: "Load more in done" }) === null).toBe(true)
  await user.click(screen.getByRole("button", { name: "Load more in To do" }))
  await shows("80 of 90 items loaded")
  // Scrolled into view, the end asks by itself.
  act(() => watched.at(-1)?.())
  await shows("90 of 90 items loaded")
  await waitFor(() => expect(cards()).toEqual([70, 20]))
  expect(screen.queryByRole("button", { name: /Load more/ }) === null).toBe(true)
})

test("a hidden column is not read, and lanes count what is not there yet", async () => {
  serve({ layout: "board", hidden: ["done"], group: "status" })
  await shows("30 of 90 items loaded")
  expect(asked.filter((r) => r.only).map((r) => r.only?.value)).toEqual(["todo"])
  expect([...document.querySelectorAll(".dv-lane-head")].map((h) => h.textContent)).toEqual([
    expect.stringContaining("70"),
    expect.stringContaining("20"),
  ])
})

test("a board shows the sums and spreads a server made", async () => {
  serve({ layout: "board", group: "status", aggregate: { op: "sum", field: "title" } })
  await shows("50 of 90 items loaded")
  expect([...document.querySelectorAll(".dv-sum")].map((s) => s.textContent)).toEqual([
    "Title: 70",
    "Title: 20",
  ])
  expect(document.querySelector(".dv-lane-head")?.textContent).toContain("To do 70")
})

test("a board changes all at once, when every column has answered", async () => {
  const user = userEvent.setup()
  serve({ layout: "board" })
  await shows("50 of 90 items loaded")
  const moved = items[0] as Item
  let open = () => {}
  gate = {
    column: "done",
    open: new Promise((done) => {
      open = () => done()
    }),
  }
  moved.status = "done"
  try {
    await user.click(screen.getByRole("button", { name: "refresh" }))
    await waitFor(() => expect(asked.filter((r) => r.only?.value === "todo")).toHaveLength(2))
    // The cards of the other column have come back: nothing moves yet.
    expect(counts()).toEqual(["70", "20"])
    await act(async () => open())
    await waitFor(() => expect(counts()).toEqual(["69", "21"]), { timeout: 10_000 })
    await waitFor(() => expect(cards()).toEqual([30, 21]))
  } finally {
    moved.status = "todo"
    gate = undefined
  }
})

test("a column with no card counts none", async () => {
  serve({ layout: "board", q: "status:todo" })
  await shows("30 of 70 items loaded")
  expect(counts()).toEqual(["70", "0"])
})

test("lanes a server did not count count their cards", async () => {
  serve({ layout: "board", group: "title", q: 'title:"Issue 1"' })
  await shows("1 of 1 items loaded")
  expect(document.querySelector(".dv-lane-head")?.textContent).toContain("1")
})

test("the columns of a board fill as they answer, the first time", async () => {
  let open = () => {}
  gate = {
    column: "done",
    open: new Promise((done) => {
      open = () => done()
    }),
  }
  try {
    serve({ layout: "board" })
    await shows("30 of 90 items loaded")
    await waitFor(() => expect(cards()).toEqual([30, 0]))
    await act(async () => open())
    await shows("50 of 90 items loaded")
  } finally {
    gate = undefined
  }
})

test("a chart is built by the server over every item, none of them sent", async () => {
  serve({ layout: "chart", chart: { x: "status", flags: ["dataTable"] } })
  const table = await screen.findByRole("table", {}, { timeout: 10_000 })
  expect([...table.querySelectorAll("tbody tr")].map((r) => r.textContent)).toEqual([
    "To do70",
    "done20",
  ])
  expect(asked).toHaveLength(1)
  expect(asked[0]).toMatchObject({ limit: 0, chart: { x: "status", type: "column" } })
  // Nothing is left to load.
  await waitFor(() => expect(screen.queryByRole("status") === null).toBe(true))
})

test("a chart stays while the next one is on its way", async () => {
  const user = userEvent.setup()
  serve({ layout: "chart", chart: { x: "status", flags: ["dataTable"] } })
  await screen.findByRole("table", {}, { timeout: 10_000 })
  let open = () => {}
  gate = {
    column: "chart",
    open: new Promise((done) => {
      open = () => done()
    }),
  }
  try {
    await user.click(screen.getByRole("button", { name: "refresh" }))
    await waitFor(() => expect(status()).toBe("Loading…"))
    expect(screen.getAllByRole("table")).toHaveLength(1)
    await act(async () => open())
    await waitFor(() => expect(screen.queryByRole("status") === null).toBe(true))
  } finally {
    gate = undefined
  }
})

test("a chart is not drawn from the rows of the view before it", async () => {
  const user = userEvent.setup()
  serve()
  await shows("60 of 90 items loaded")
  let open = () => {}
  gate = {
    column: "chart",
    open: new Promise((done) => {
      open = () => done()
    }),
  }
  try {
    await user.click(screen.getByRole("button", { name: "chart" }))
    expect(screen.getByText("Loading…", { selector: ".dv-empty" }).tagName).toBe("P")
    expect(screen.queryByRole("figure") === null).toBe(true)
    await act(async () => open())
    await screen.findByRole("figure", {}, { timeout: 10_000 })
  } finally {
    gate = undefined
  }
})

test("a chart is named in the language given, and waits for its own numbers", async () => {
  asked.length = 0
  failing = false
  function French() {
    const view = useServerView({
      fields,
      state: { ...defaultState(), layout: "chart" },
      load,
      locale: "fr",
    })
    return (
      <DataViewer
        aria-label="Issues"
        fields={fields}
        value={{ ...defaultState(), layout: "chart" }}
        onValueChange={() => {}}
        result={view.result}
        pages={view.pages}
      >
        <ViewBody />
      </DataViewer>
    )
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <French />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(asked[0]?.locale).toBe("fr"))
})

test("each block of a dashboard is read on its own, within the dashboard's filter", async () => {
  asked.length = 0
  failing = false
  const dashboard: DashboardDef = {
    sections: [{ id: "s1", layout: "thirds", height: "m" }],
    blocks: [
      { id: "b1", kind: "stat", title: "Done", section: "s1", slot: 0, view: "q=status%3Adone" },
      { id: "b2", kind: "table", title: "Rows", section: "s1", slot: 1 },
      { id: "b3", kind: "text", title: "Note", section: "s1", slot: 2, text: "Hello" },
    ],
  }
  function Board() {
    const state: ViewState = { ...defaultState(), layout: "dashboard", q: "Issue" }
    const view = useServerView({ fields, state, load })
    return (
      <DataViewer
        aria-label="Issues"
        fields={fields}
        value={state}
        onValueChange={() => {}}
        result={view.result}
        pages={view.pages}
      >
        <DashboardView value={dashboard} onValueChange={() => {}} />
      </DataViewer>
    )
  }
  const errors = vi.spyOn(console, "error")
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Board />
    </QueryClientProvider>,
  )
  const stat = () => screen.getByRole("region", { name: "Done" })
  await waitFor(() => expect(stat().textContent).toContain("20"), { timeout: 10_000 })
  const table = screen.getByRole("region", { name: "Rows" })
  await waitFor(() => expect(table.textContent).toContain("30 of 90 items loaded"))
  // The dashboard itself asks for numbers alone.
  expect(asked.find((r) => !r.within)).toMatchObject({ limit: 0, q: "Issue" })
  expect(asked.find((r) => r.q === "status:done")).toMatchObject({
    limit: 0,
    within: { q: "Issue" },
  })
  // Nothing of a block's view lands on its element by mistake.
  expect(errors.mock.calls.filter(([message]) => String(message).includes("for prop"))).toEqual([])
  errors.mockRestore()
})

test("a column that fails is said", async () => {
  brokenColumns = true
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  asked.length = 0
  failing = false
  render(
    <QueryClientProvider client={client}>
      <Served initial={{ ...defaultState(), layout: "board" }} />
    </QueryClientProvider>,
  )
  expect((await screen.findByRole("alert")).textContent).toContain("couldn't be loaded")
  brokenColumns = false
})

test("groups and slices show the server's counts, not those of the rows there", async () => {
  serve({ group: "status", slice: "status", closed: ["todo", "done"] })
  await shows("30 of 90 items loaded")
  const panel = screen.getByRole("button", { name: "Stop slicing" }).closest("aside")
  expect(
    within(panel as HTMLElement)
      .getByText("To do")
      .closest("button")?.textContent,
  ).toBe("To do70")
})

test("a view with nothing in it says so, and keeps none of the last one", async () => {
  const user = userEvent.setup()
  serve()
  await shows("60 of 90 items loaded")
  await user.click(screen.getByRole("button", { name: "filter it all out" }))
  await screen.findByText("No item matches this view.")
})

test("a request that fails is said, and can be made again", async () => {
  const user = userEvent.setup()
  serve()
  failing = true
  await user.click(screen.getByRole("button", { name: "refresh" }))
  expect((await screen.findByRole("alert")).textContent).toContain("The items couldn't be loaded")
  failing = false
  await user.click(screen.getByRole("button", { name: "Retry" }))
  await shows("60 of 90 items loaded")
})

test("an app can leave the page size and the cache key to the hook", async () => {
  asked.length = 0
  failing = false
  function Bare() {
    const view = useServerView({ fields, state: defaultState(), load })
    return (
      <DataViewer
        aria-label="Issues"
        fields={fields}
        value={defaultState()}
        onValueChange={() => {}}
        result={view.result}
        pages={view.pages}
      >
        <PageStatus />
      </DataViewer>
    )
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Bare />
    </QueryClientProvider>,
  )
  await shows("30 of 90 items loaded")
  expect(asked).toEqual([toRequest(defaultState())])
})

test("a view with all its items has no page status", () => {
  render(
    <DataViewer
      aria-label="Issues"
      fields={fields}
      items={items}
      value={defaultState()}
      onValueChange={() => {}}
    >
      <PageStatus />
    </DataViewer>,
  )
  expect(screen.queryByRole("status") === null).toBe(true)
})
