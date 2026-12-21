import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { memo, type ReactNode } from "react"
import { expect, test, vi } from "vitest"
import { runView } from "../model/engine.ts"
import { field } from "../model/fields.ts"
import { defaultState } from "../model/state.ts"
import { Harness } from "./harness.tsx"
import { DataViewer, useItemActions, useViewer } from "./viewer.tsx"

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

test("callbacks written inline don't render the layouts again, and the latest one is used", async () => {
  let renders = 0
  const calls: string[] = []
  const Layout = memo(function Layout(): ReactNode {
    const { commit, changeCalendar, result } = useViewer()
    renders++
    return (
      <button
        type="button"
        onClick={() => {
          void commit(items[0] as (typeof items)[number], { title: "New" })
          changeCalendar?.([])
        }}
      >
        Save {result.total}
      </button>
    )
  })
  function Actions(): ReactNode {
    return <p>{useItemActions()?.(items[0] as (typeof items)[number])}</p>
  }
  const state = defaultState()
  const result = runView(items, fields, state)
  const app = (name: string) => (
    <DataViewer
      fields={fields}
      result={result}
      value={state}
      onValueChange={() => {}}
      onItemChange={() => void calls.push(`item ${name}`)}
      onCalendarChange={() => void calls.push(`calendar ${name}`)}
      itemActions={() => <span>{name}</span>}
    >
      <Layout />
      <Actions />
    </DataViewer>
  )
  const view = render(app("first"))
  const before = renders
  view.rerender(app("second"))
  expect(renders).toBe(before)
  expect(screen.getByText("second")).toBeTruthy()
  await userEvent.click(screen.getByRole("button", { name: "Save 1" }))
  expect(calls).toEqual(["item second", "calendar second"])
})
