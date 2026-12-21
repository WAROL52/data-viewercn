import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test, vi } from "vitest"
import { runView, type ViewRequest, type ViewResponse } from "../model/engine.ts"
import { field, type Item } from "../model/fields.ts"
import { summarizeRoadmap } from "../model/roadmap.ts"
import { defaultState, type ViewState } from "../model/state.ts"
import { useServerView } from "./use-server-view.ts"
import { ViewBody } from "./view-body.tsx"
import { DataViewer } from "./viewer.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  start: field.date({ label: "Start" }),
  due: field.date({ label: "Due" }),
  ship: field.date({ label: "Ship" }),
}
const items: Item[] = Array.from({ length: 90 }, (_, i) => ({
  id: i + 1,
  title: `Issue ${i + 1}`,
  status: i < 70 ? "todo" : "done",
  start: "2026-03-02",
  due: "2026-03-09",
  // One of the first page, and one of the last.
  ...(i === 0 ? { ship: "2026-03-12" } : {}),
  ...(i === 89 ? { ship: "2026-03-20" } : {}),
}))

const watched: (() => void)[] = []
class Watcher {
  constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    watched.push(() => this.seen([{ isIntersecting: true }]))
    this.seen([{ isIntersecting: false }])
  }
  disconnect() {}
}
vi.stubGlobal("IntersectionObserver", Watcher)

// jsdom lays nothing out: give the roadmap a height, so that it renders the rows in view.
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get() {
    return (this as HTMLElement).dataset.slot === "roadmap" ? 360 : 0
  },
})
Object.defineProperty(HTMLElement.prototype, "scrollTo", {
  configurable: true,
  value: () => {},
})

const asked: ViewRequest[] = []

/** A server made of the browser's engine. */
async function load(request: ViewRequest): Promise<ViewResponse> {
  asked.push(request)
  const view = runView(items, fields, { ...defaultState(), group: request.group as string })
  const sorted = view.groups ? view.groups.flatMap((g) => g.items) : view.items
  const from = Number(request.cursor ?? 0)
  const to = from + 30
  return {
    items: sorted.slice(from, to),
    total: sorted.length,
    ...(to < sorted.length ? { next: String(to) } : {}),
    // As a server does for a list, which it can't group by.
    ...(view.groups && request.group !== "title"
      ? {
          groups: view.groups.map((g) => ({
            key: g.key,
            count: g.items.length,
            aggregate: g.items.length,
            // As a server counts how a group spreads: here, one share of the first.
            ...(g.key === "todo"
              ? { spread: { field: "status", counts: [{ value: "todo", count: g.items.length }] } }
              : {}),
          })),
        }
      : {}),
    ...(request.roadmap ? { roadmap: summarizeRoadmap(view.items, fields, request.roadmap) } : {}),
  }
}

function Served({ initial }: { initial: ViewState }) {
  const [state, setState] = useState(initial)
  const view = useServerView({ fields, state, load })
  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      value={state}
      onValueChange={setState}
      result={view.result}
      pages={view.pages}
      today="2026-03-10"
    >
      <ViewBody />
    </DataViewer>
  )
}

async function serve(more: Partial<ViewState> = {}) {
  asked.length = 0
  watched.length = 0
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Served
        initial={{
          ...defaultState(),
          layout: "roadmap",
          start: "start",
          end: "due",
          markers: ["ship"],
          ...more,
        }}
      />
    </QueryClientProvider>,
  )
  await screen.findByText("30 of 90 items loaded", {}, { timeout: 10_000 })
}

const rows = () => document.querySelectorAll(".dv-gantt-row").length

test("the counts and markers are of every item, and rows come with the scroll", async () => {
  await serve({ group: "status" })
  expect(asked[0]?.roadmap).toEqual({ start: "start", end: "due", markers: ["ship"] })
  expect(screen.getByText("90 items").className).toBe("dv-gantt-corner")
  // Its spread too, as the server counted it rather than from the 30 rows there.
  expect(screen.getByRole("button", { name: /To do/ }).textContent).toContain("To do 70")
  expect(screen.getByRole("button", { name: /done/ }).textContent).toContain("20")
  // The marker of an item whose row is still to come is already there.
  expect(screen.getByRole("button", { name: /Issue 90/ }).textContent).toBe("1")
  expect(rows()).toBeLessThan(30)
  await act(async () => watched.at(-1)?.())
  await screen.findByText("60 of 90 items loaded")
  await act(async () => watched.at(-1)?.())
  await screen.findByText("90 of 90 items loaded")
  expect(rows()).toBeLessThan(30)
  expect(document.querySelector('[data-slot="dv-gantt-more"]') === null).toBe(true)
})

test("groups a server can't count are counted from the rows there", async () => {
  await serve({ group: "title" })
  // One group a title, of the 30 rows there; the corner still counts every item.
  expect(document.querySelectorAll(".dv-lane-head")).toHaveLength(30)
  expect(screen.getByText("90 items").className).toBe("dv-gantt-corner")
})

test("a marker leads to a row still to come: pages are read until it is there", async () => {
  const user = userEvent.setup()
  await serve()
  await user.click(screen.getByRole("button", { name: /Issue 90/ }))
  const found = await screen.findByRole("button", { name: "Issue 90" }, { timeout: 10_000 })
  await waitFor(() => expect(found.closest(".dv-gantt-row")?.hasAttribute("data-found")).toBe(true))
  expect(asked.map((r) => r.cursor)).toEqual([undefined, "30", "60"])
})

test("the card of a marker says a row still to come is further down", async () => {
  const user = userEvent.setup()
  await serve({ markers: ["ship"] })
  await user.hover(screen.getByRole("button", { name: /Issue 90/ }))
  expect(
    await screen.findByRole("button", { name: "Issue 90, below" }, { timeout: 5_000 }),
  ).toBeDefined()
})

test("a marker leads into a closed group, which opens", async () => {
  const user = userEvent.setup()
  await serve({ group: "status", closed: ["done"] })
  await user.click(screen.getByRole("button", { name: /Issue 90/ }))
  await screen.findByRole("button", { name: "Issue 90" }, { timeout: 10_000 })
})
