import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { beforeAll, expect, test } from "vitest"
import { type DashboardDef, defaultDashboard } from "../model/dashboard.ts"
import { field } from "../model/fields.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { DashboardView } from "./dashboard.tsx"
import { Harness } from "./harness.tsx"

beforeAll(chartReady, 90_000)

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", points: 3 },
  { id: 2, title: "Cart", status: "done", points: 5 },
]

let latest: DashboardDef = defaultDashboard()

function Stateful({ initial }: { initial?: DashboardDef }) {
  const [value, setValue] = useState(initial ?? defaultDashboard())
  latest = value
  return (
    <Harness fields={fields} items={items}>
      <DashboardView value={value} onValueChange={setValue} />
    </Harness>
  )
}

test("each kind of section shows its content", () => {
  const def = defaultDashboard()
  const sections = [
    ...def.sections,
    {
      id: "t",
      kind: "text" as const,
      title: "Notes",
      row: "r1",
      span: 1,
      rowSpan: 1,
      q: "",
      text: "Hello",
    },
    {
      id: "c",
      kind: "stat" as const,
      title: "Points",
      row: "r1",
      span: 1,
      rowSpan: 1,
      q: "status:todo",
      stat: { aggregate: { op: "sum" as const, field: "points" }, label: "Total points" },
    },
    {
      id: "d",
      kind: "stat" as const,
      title: "Default stat",
      row: "r1",
      span: 1,
      rowSpan: 1,
      q: "",
    },
    {
      id: "m",
      kind: "table" as const,
      title: "Mini",
      row: "r1",
      span: 1,
      rowSpan: 1,
      q: "",
      table: { fields: ["title"], limit: 1 },
    },
    {
      id: "n",
      kind: "table" as const,
      title: "Mini defaults",
      row: "r1",
      span: 1,
      rowSpan: 1,
      q: "",
    },
  ]
  render(<Stateful initial={{ ...def, sections }} />)
  expect(screen.getByText("Hello")).toBeTruthy()
  expect(screen.getByText("Total points")).toBeTruthy()
  expect(screen.getAllByRole("heading", { level: 3 }).length).toBe(sections.length)
})

test("editing adds sections and rows, and changes a section's size", async () => {
  const user = userEvent.setup()
  render(<Stateful />)
  await user.click(screen.getByRole("button", { name: "Edit dashboard" }))
  await user.click(screen.getByRole("button", { name: "Add row" }))
  expect(latest.rows).toHaveLength(3)
  await user.click(screen.getByRole("button", { name: "Add section" }))
  await user.click(screen.getByRole("menuitem", { name: "Text" }))
  expect(latest.sections.at(-1)?.kind).toBe("text")
  const first = latest.sections[0]
  const menus = screen.getAllByRole("button", { name: "Actions" })
  for (const [action, check] of [
    ["Wider", (s: typeof first) => s?.span === 2],
    ["Taller", (s: typeof first) => s?.rowSpan === 2],
    ["Narrower", (s: typeof first) => s?.span === 1],
    ["Shorter", (s: typeof first) => s?.rowSpan === 1],
  ] as const) {
    await user.click(menus[0] as HTMLElement)
    await user.click(screen.getByRole("menuitem", { name: action }))
    expect(check(latest.sections[0]), action).toBe(true)
  }
  await user.click(menus[0] as HTMLElement)
  await user.click(screen.getByRole("menuitem", { name: "Duplicate" }))
  expect(latest.sections.length).toBe(6)
  await user.click(screen.getByRole("button", { name: "Done" }))
  expect(screen.queryByRole("button", { name: "Add row" })).toBeNull()
})

test("deleting a section asks first, and only a yes removes it", async () => {
  const user = userEvent.setup()
  render(<Stateful />)
  await user.click(screen.getByRole("button", { name: "Edit dashboard" }))
  const count = latest.sections.length
  await user.click(screen.getAllByRole("button", { name: "Actions" })[0] as HTMLElement)
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(latest.sections).toHaveLength(count)
  await user.click(screen.getAllByRole("button", { name: "Actions" })[0] as HTMLElement)
  await user.click(screen.getByRole("menuitem", { name: "Delete" }))
  const again = await screen.findByRole("alertdialog")
  await user.click(within(again).getByRole("button", { name: "Delete" }))
  expect(latest.sections).toHaveLength(count - 1)
})

test("an agent moves a section to another row while editing", async () => {
  const user = userEvent.setup()
  render(<Stateful />)
  await user.click(screen.getByRole("button", { name: "Edit dashboard" }))
  const agent = createAgent()
  const first = latest.sections[0]
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Dashboard", action: "move", args: [first?.id, "r2", 0] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(latest.sections.find((s) => s.id === first?.id)?.row).toBe("r2")
})

test("a section filter knows who @me is", () => {
  const def = defaultDashboard()
  const [first] = def.sections
  render(
    <Harness
      fields={{ ...fields, owner: field.text() }}
      items={[
        { id: 1, title: "a", owner: "ana" },
        { id: 2, title: "b", owner: "bo" },
      ]}
      me="ana"
    >
      <DashboardView
        value={{
          ...def,
          sections: [{ ...(first as (typeof def.sections)[number]), kind: "stat", q: "owner:@me" }],
        }}
        onValueChange={() => {}}
      />
    </Harness>,
  )
  expect(screen.getByText("1")).toBeTruthy()
})
