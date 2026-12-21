import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: { type: "select" },
  start: field.date({ label: "Start" }),
  closed: field.date({ label: "Closed" }),
} as const
const items = [
  { id: 1, status: "a", start: "2026-03-02", closed: "2026-03-10" },
  { id: 2, status: "b", start: "2026-04-01", closed: null },
]

beforeAll(chartReady, 90_000)

function open(query: string) {
  const adapter = createMemoryUrlAdapter(query)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter} today="2026-04-15">
      <ChartView />
    </Harness>,
  )
  const menu = () => user.click(screen.getByRole("button", { name: "Configure" }))
  const row = (label: string) => screen.queryByRole("menuitem", { name: new RegExp(`^${label}:`) })
  const pick = async (label: string, option: string) => {
    await menu()
    await user.click(row(label) as HTMLElement)
    await user.click(await screen.findByRole("menuitemradio", { name: option }))
    await user.keyboard("{Escape}{Escape}")
  }
  return { adapter, user, menu, row, pick }
}

test("a burn-up is set up from the menu, with its own rows", async () => {
  const { adapter, menu, row, pick, user } = open("layout=chart&x=status")
  await pick("Layout", "Burn up")
  expect(screen.getByRole("heading").textContent).toBe("Count of items over time, from Start")
  await menu()
  for (const label of ["Start date", "Closing date", "Period", "Group dates by"])
    expect(row(label) === null).toBe(false)
  for (const label of ["X-axis", "Variant", "Statistics", "Sort by value"])
    expect(row(label) === null).toBe(true)
  await user.keyboard("{Escape}")
  await pick("Period", "2 weeks")
  await pick("Group dates by", "Week")
  expect(adapter.read().get("cperiod")).toBe("2w")
  expect(adapter.read().get("cbucket")).toBe("week")
  await pick("Period", "All")
  await pick("Group dates by", "Auto")
  expect(adapter.read().get("cperiod")).toBeNull()
  expect(adapter.read().get("cbucket")).toBeNull()
  await pick("Closing date", "None")
  expect(adapter.read().get("cdone")).toBe("-")
})

test("pressing a bucket of a burn-up filters nothing", async () => {
  const { adapter, user } = open("layout=chart&chart=burnup&cbucket=month")
  const [mark] = screen.getAllByRole("button", { name: /^Mar 2026/ })
  await user.click(mark as HTMLElement)
  expect(adapter.read().get("slice")).toBeNull()
  expect((mark as HTMLElement).getAttribute("aria-label")).toBe("Mar 2026: Completed 1, Open 0")
})

test("dates are gathered by the unit chosen, and a filter says its bucket", async () => {
  const { adapter, pick, user } = open("layout=chart&x=start")
  await pick("Group dates by", "Quarter")
  expect(adapter.read().get("cbucket")).toBe("quarter")
  const [mark] = screen.getAllByRole("button", { name: /^Q1 2026/ })
  await user.click(mark as HTMLElement)
  expect(adapter.read().get("sliceValue")).toBe("2026-Q1")
  expect(screen.getByRole("button", { name: "Clear Start: Q1 2026" }).textContent).toBe(
    "Start: Q1 2026",
  )
})
