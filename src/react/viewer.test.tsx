import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { type ReactNode, useState } from "react"
import { expect, test, vi } from "vitest"
import { runView } from "../model/engine.ts"
import { field } from "../model/fields.ts"
import { defaultState } from "../model/state.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { useViewState } from "./use-view-state.ts"
import { DataViewer, useViewer } from "./viewer.tsx"

const fields = { title: field.text({ label: "Title" }) }
const items = [{ id: 1, title: "Login" }]

function Probe(): ReactNode {
  const { t, locale, editable, result, today } = useViewer()
  return (
    <p>
      {t("common.close")}|{locale}|{String(editable)}|{result.total}|{today}
    </p>
  )
}

test("a layout outside a viewer says so", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {})
  expect(() => render(<Probe />)).toThrow("useViewer must be used inside a DataViewer")
  spy.mockRestore()
})

test("the viewer gives translations, the locale, the result and whether items can change", () => {
  render(
    <Harness fields={fields} items={items} locale="fr" today="2026-03-10">
      <Probe />
    </Harness>,
  )
  expect(screen.getByText("Fermer|fr|false|1|2026-03-10")).toBeTruthy()
})

test("an own translator, messages and a server result are used", () => {
  const result = runView(items, fields, defaultState())
  render(
    <DataViewer
      aria-label="x"
      fields={fields}
      result={result}
      value={defaultState()}
      onValueChange={() => {}}
      t={() => "custom"}
      onItemChange={() => {}}
    >
      <Probe />
    </DataViewer>,
  )
  expect(screen.getByText(/^custom\|en\|true\|1\|\d{4}-\d{2}-\d{2}$/)).toBeTruthy()
})

test("custom messages override the built-in ones, and a refused commit returns its message", async () => {
  let refused: string | undefined
  function Committer(): ReactNode {
    const { commit } = useViewer()
    return (
      <button
        type="button"
        onClick={async () => {
          refused = await commit({ id: 1 }, { title: "x" })
        }}
      >
        go
      </button>
    )
  }
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      messages={{ "common.close": "Shut" }}
      onItemChange={() => "No."}
    >
      <Probe />
      <Committer />
    </Harness>,
  )
  expect(screen.getByText(/^Shut\|/)).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "go" }))
  expect(refused).toBe("No.")
})

test("a commit that returns nothing is accepted", async () => {
  let outcome: string | undefined = "unset"
  function Committer(): ReactNode {
    const { commit } = useViewer()
    return (
      <button
        type="button"
        onClick={async () => {
          outcome = await commit({ id: 1 }, {})
        }}
      >
        go
      </button>
    )
  }
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} onItemChange={() => {}}>
      <Committer />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "go" }))
  expect(outcome).toBeUndefined()
})

test("useViewState reads the URL, writes it, and replaces the entry when an item closes", () => {
  const adapter = createMemoryUrlAdapter("layout=board")
  const writes: string[] = []
  const original = adapter.write
  adapter.write = (params, mode) => {
    writes.push(`${mode}:${params.toString()}`)
    original(params, mode)
  }
  function Hook(): ReactNode {
    const [state, set] = useViewState(fields, { adapter })
    const [n, setN] = useState(0)
    return (
      <>
        <p>{state.layout}</p>
        <button
          type="button"
          onClick={() => {
            set({ ...state, item: "1" }, { reason: "item-open" } as never)
            set({ ...state, item: undefined }, { reason: "item-close" } as never)
            setN(n + 1)
          }}
        >
          go
        </button>
      </>
    )
  }
  render(<Hook />)
  expect(screen.getByText("board")).toBeTruthy()
  screen.getByRole("button", { name: "go" }).click()
  expect(writes.map((w) => w.split(":")[0])).toEqual(["push", "replace"])
})

test("without an adapter it falls back to the browser history, or memory on the server", () => {
  function Hook(): ReactNode {
    const [state] = useViewState(fields, { search: "layout=chart" })
    return <p>{state.layout}</p>
  }
  window.history.replaceState(null, "", "/?layout=roadmap")
  render(<Hook />)
  expect(screen.getByText("roadmap")).toBeTruthy()
  window.history.replaceState(null, "", "/")
})

test("a server render reads the search it was given", async () => {
  const { renderToString } = await import("react-dom/server")
  function Hook(): ReactNode {
    const [state] = useViewState(fields, { search: "layout=board" })
    return <p>{state.layout}</p>
  }
  const window_ = globalThis.window
  Object.defineProperty(globalThis, "window", { value: undefined, configurable: true })
  try {
    expect(renderToString(<Hook />)).toContain("board")
  } finally {
    Object.defineProperty(globalThis, "window", { value: window_, configurable: true })
  }
})
