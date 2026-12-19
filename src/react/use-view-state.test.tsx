import { act, render, screen } from "@testing-library/react"
import { useState } from "react"
import { renderToString } from "react-dom/server"
import { expect, test } from "vitest"
import type { ViewerChangeDetails } from "../core/viewer/viewer.ts"
import { field } from "../model/fields.ts"
import { parseState, type ViewState } from "../model/state.ts"
import { createHistoryAdapter, createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { useAdapterLocation, useViewState } from "./use-view-state.ts"

const fields = { title: field.text({ label: "Title" }) }
const details = (reason: ViewerChangeDetails["reason"]) => ({ reason }) as ViewerChangeDetails

const parse = (search: string) => parseState(new URLSearchParams(search), fields)

/** A router whose navigation lands only when `land` is called, with the search it chooses. */
function slowRouter(initial: string) {
  const calls: string[] = []
  let setSearch: (search: string) => void = () => {}
  let view: ReturnType<typeof useViewState> | undefined
  function Host() {
    const [search, set] = useState(initial)
    setSearch = set
    view = useViewState(fields, {
      search,
      navigate: (next, mode) => void calls.push(`${mode}|${next}`),
    })
    return <p>{view[0].layout}</p>
  }
  return {
    Host,
    calls,
    change: (next: ViewState, reason: ViewerChangeDetails["reason"]) =>
      act(() => view?.[1](next, details(reason))),
    land: (search: string) => act(() => setSearch(search)),
  }
}

test("the state comes from the router's search, and other params are kept when it changes", () => {
  const { Host, calls, change } = slowRouter("layout=board&utm=1")
  render(<Host />)
  expect(screen.getByText("board")).toBeTruthy()
  change(parse("layout=chart"), "layout-press")
  expect(calls).toEqual(["push|utm=1&layout=chart"])
})

test("a change shows at once, then gives way to whatever the router reports", () => {
  const { Host, change, land } = slowRouter("layout=board")
  render(<Host />)
  change(parse("layout=roadmap"), "layout-press")
  expect(screen.getByText("roadmap")).toBeTruthy()
  land("layout=roadmap")
  expect(screen.getByText("roadmap")).toBeTruthy()
  land("layout=chart")
  expect(screen.getByText("chart")).toBeTruthy()
})

test("going back to an earlier search is not mistaken for a change still on its way", () => {
  const { Host, change, land } = slowRouter("")
  render(<Host />)
  change(parse("layout=board"), "layout-press")
  land("layout=board")
  land("")
  expect(screen.queryByText("board")).toBeNull()
  expect(screen.getByText("table")).toBeTruthy()
})

test("closing an item replaces the history entry and every other change pushes one", () => {
  const { Host, calls, change } = slowRouter("item=1")
  render(<Host />)
  change(parse(""), "item-close")
  change(parse("item=2"), "item-open")
  expect(calls.map((c) => c.split("|")[0])).toEqual(["replace", "push"])
})

test("an adapter location reads the adapter, follows it, and navigates through it", () => {
  const adapter = createMemoryUrlAdapter("layout=board")
  let location: ReturnType<typeof useAdapterLocation> | undefined
  function Probe() {
    location = useAdapterLocation(adapter)
    return <p>{location.search}</p>
  }
  render(<Probe />)
  expect(screen.getByText("layout=board")).toBeTruthy()
  act(() => location?.navigate("layout=chart", "push"))
  expect(adapter.read().get("layout")).toBe("chart")
  expect(screen.getByText("layout=chart")).toBeTruthy()
})

test("a server render uses the search it was given", () => {
  const adapter = createMemoryUrlAdapter("")
  function Probe() {
    return <p>{useAdapterLocation(adapter, "layout=roadmap").search}</p>
  }
  expect(renderToString(<Probe />)).toContain("layout=roadmap")
})

test("on the browser history, back and forward update the location", () => {
  window.history.replaceState(null, "", "/?layout=board")
  const adapter = createHistoryAdapter(window)
  function Probe() {
    return <p>{useAdapterLocation(adapter).search}</p>
  }
  render(<Probe />)
  act(() => adapter.write(new URLSearchParams("layout=chart"), "push"))
  expect(screen.getByText("layout=chart")).toBeTruthy()
  act(() => {
    window.history.replaceState(null, "", "/?layout=table")
    window.dispatchEvent(new PopStateEvent("popstate"))
  })
  expect(screen.getByText("layout=table")).toBeTruthy()
  window.history.replaceState(null, "", "/")
})
