import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, status: "todo", team: "a", points: 3 },
  { id: 2, status: "done", team: "b", points: 5 },
]

function open(query = "layout=chart") {
  const adapter = createMemoryUrlAdapter(query)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  const choose = async (name: string, option: string) => {
    await user.click(screen.getByRole("combobox", { name }))
    await user.click(await screen.findByRole("option", { name: option }))
  }
  return { adapter, user, choose }
}

test("the chart says what it draws", () => {
  open("layout=chart&x=status&cgroup=team&y=sum:points")
  expect(screen.getByRole("heading").textContent).toBe("Sum of Points by status, grouped by team")
})

test("Configure opens a panel that sets the layout, the axes and the grouping", async () => {
  const { adapter, user, choose } = open()
  expect(screen.getByRole("heading").textContent).toBe("Count of items by status")
  expect(screen.queryByRole("combobox")).toBeNull()
  await user.click(screen.getByRole("button", { name: "Configure" }))
  await choose("Layout", "Stacked bar")
  await choose("X-axis", "team")
  await choose("Group by (optional)", "status")
  expect(adapter.read().get("chart")).toBe("stacked-bar")
  expect(adapter.read().get("x")).toBe("team")
  expect(adapter.read().get("cgroup")).toBe("status")
  await choose("Group by (optional)", "None")
  expect(adapter.read().get("cgroup")).toBeNull()
  await choose("Sort by value", "Descending")
  expect(adapter.read().get("csort")).toBe("desc")
})

test("the Y-axis counts items, or aggregates a number field", async () => {
  const { adapter, user, choose } = open()
  await user.click(screen.getByRole("button", { name: "Configure" }))
  expect(screen.queryByRole("combobox", { name: "Field" })).toBeNull()
  await choose("Y-axis", "Sum")
  expect(adapter.read().get("y")).toBe("sum:points")
  await choose("Y-axis", "Average")
  expect(adapter.read().get("y")).toBe("avg:points")
  await choose("Field", "Points")
  await choose("Y-axis", "Count")
  expect(adapter.read().get("y")).toBe("count")
})

test("the aggregated field is chosen among the number fields", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter("layout=chart&y=sum:points")
  render(
    <Harness
      fields={{ ...fields, hours: field.number({ label: "Hours" }) }}
      items={items}
      adapter={adapter}
    >
      <ChartView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "Configure" }))
  await user.click(screen.getByRole("combobox", { name: "Field" }))
  await user.click(await screen.findByRole("option", { name: "Hours" }))
  expect(adapter.read().get("y")).toBe("sum:hours")
})

test("only the options of the layout are offered", async () => {
  const { adapter, user, choose } = open()
  await user.click(screen.getByRole("button", { name: "Configure" }))
  await user.click(screen.getByRole("checkbox", { name: "Show data table" }))
  await user.click(screen.getByRole("checkbox", { name: "Show values" }))
  await user.click(screen.getByRole("checkbox", { name: "Median" }))
  expect(adapter.read().get("cflags")).toBe("dataTable")
  expect(adapter.read().get("cstats")).toBe("median")
  await user.click(screen.getByRole("checkbox", { name: "Median" }))
  expect(adapter.read().get("cstats")).toBeNull()
  expect(screen.queryByRole("checkbox", { name: "Donut" })).toBeNull()
  await choose("Layout", "Pie")
  expect(screen.queryByRole("combobox", { name: "Group by (optional)" })).toBeNull()
  expect(screen.queryByRole("combobox", { name: "Sort by value" })).toBeNull()
  expect(screen.getByRole("checkbox", { name: "Donut" })).toBeTruthy()
  await choose("Max slices", "4")
  expect(adapter.read().get("cmax")).toBe("4")
  await choose("Max slices", "All")
  expect(adapter.read().get("cmax")).toBeNull()
})

test("the panel closes from its own button", async () => {
  const { user } = open()
  await user.click(screen.getByRole("button", { name: "Configure" }))
  await user.click(screen.getByRole("button", { name: "Close" }))
  expect(screen.queryByRole("combobox")).toBeNull()
})

test("without a number field, only counting is offered", async () => {
  const user = userEvent.setup()
  render(
    <Harness fields={{ status: fields.status }} items={items}>
      <ChartView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "Configure" }))
  expect(screen.queryByRole("combobox", { name: "Y-axis" })).toBeNull()
})

test("one series needs no legend, and is named after what it measures", () => {
  open("layout=chart&x=status&cflags=legend,dataTable")
  expect(screen.queryByRole("list") === null).toBe(true)
  expect(screen.getByRole("columnheader", { name: "Count" })).toBeTruthy()
})

test("hovering a mark shows its values", async () => {
  const { user } = open("layout=chart&x=status&cgroup=team")
  expect(screen.getByRole("button", { name: /^To do: / }).getAttribute("data-slot")).toBe(
    "chart-mark",
  )
  await user.hover(screen.getByRole("button", { name: /^To do: / }))
  const [card] = await screen.findAllByTestId("chart-tip")
  expect(card?.textContent).toBe("To doa1b0")
  // Outside the drawing, where an HTML card can show.
  expect(card?.closest("svg") === null).toBe(true)
  expect(card?.closest("[hidden]") === null).toBe(true)
})
