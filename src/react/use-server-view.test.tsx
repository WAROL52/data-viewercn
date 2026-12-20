import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test } from "vitest"
import { runView, toRequest, type ViewRequest, type ViewResponse } from "../model/engine.ts"
import { field, type Item } from "../model/fields.ts"
import { defaultState, type ViewState } from "../model/state.ts"
import { PageStatus } from "./page-status.tsx"
import { SlicePanel } from "./slice-panel.tsx"
import { useServerView } from "./use-server-view.ts"
import { ViewBody } from "./view-body.tsx"
import { DataViewer } from "./viewer.tsx"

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

/** A server made of the browser's engine: pages of items, numbers over all of them. */
async function load(request: ViewRequest): Promise<ViewResponse> {
  asked.push(request)
  if (failing) throw new Error("down")
  const state = {
    ...defaultState(),
    q: request.q,
    ...(request.group ? { group: request.group } : {}),
  }
  const all = runView(items, fields, state)
  const from = Number(request.cursor ?? 0)
  const to = from + (request.limit ?? 30)
  return {
    items: all.items.slice(from, to),
    total: all.total,
    ...(to < all.total ? { next: String(to) } : {}),
    ...(all.groups
      ? {
          groups: all.groups.map((g) => ({
            key: g.key,
            count: g.items.length,
            aggregate: g.items.length,
          })),
        }
      : {}),
    ...(request.sliceBy
      ? {
          slices: [
            { value: "todo", count: 70 },
            { value: "done", count: 20 },
          ],
        }
      : {}),
  }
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
      <button type="button" onClick={view.refresh}>
        refresh
      </button>
    </DataViewer>
  )
}

function serve(more: Partial<ViewState> = {}) {
  asked.length = 0
  failing = false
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

test("a board has a button for the next page", async () => {
  const user = userEvent.setup()
  serve({ layout: "board", columns: "status" })
  await shows("30 of 90 items loaded")
  await user.click(screen.getByRole("button", { name: "Load more" }))
  await shows("60 of 90 items loaded")
})

test("groups and slices show the server's counts, not those of the rows there", async () => {
  serve({ layout: "board", columns: "status", group: "status", slice: "status" })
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
