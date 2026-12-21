import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { ChartView } from "./chart.tsx"
import { Harness } from "./harness.tsx"

const fields = {
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }], { label: "Status" }),
  team: field.select([{ value: "a" }, { value: "b" }], { label: "Team" }),
}
const items = [
  { id: 1, status: "todo", team: "a" },
  { id: 2, status: "done", team: "b" },
  { id: 3, status: null, team: "a" },
]

beforeAll(chartReady, 90_000)

function open(query: string) {
  const adapter = createMemoryUrlAdapter(`layout=chart&x=status&${query}`)
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <ChartView />
    </Harness>,
  )
  const slice = () => [adapter.read().get("slice"), adapter.read().get("sliceValue")]
  const mark = (name: RegExp) => screen.getByRole("button", { name })
  const chip = () => screen.queryByRole("button", { name: /^Clear / })
  return { user, slice, mark, chip }
}

test("a chart that filters says so, and gives the slicing back as it was", async () => {
  const { user, slice, mark, chip } = open("slice=team")
  expect(chip() === null).toBe(true)
  await user.click(mark(/^To do: /))
  expect(slice()).toEqual(["status", "todo"])
  expect(chip()?.textContent).toBe("Status: To do")
  await user.click(chip() as HTMLElement)
  expect(slice()).toEqual(["team", null])
  expect(chip() === null).toBe(true)
})

test("pressing the same category again removes its filter", async () => {
  const { user, slice, mark } = open("")
  await user.click(mark(/^To do: /))
  await user.click(mark(/^To do: /))
  expect(slice()).toEqual([null, null])
})

test("from the keyboard, the focus goes back to the chart", async () => {
  const { user, slice, mark, chip } = open("")
  await user.click(mark(/^done: /))
  ;(chip() as HTMLElement).focus()
  await user.keyboard("{Enter}")
  expect(slice()).toEqual([null, null])
  expect(document.activeElement === mark(/^done: /)).toBe(true)
})

test("a filter the chart did not set keeps the slicing and drops its value", async () => {
  const { user, slice, chip } = open("slice=status&sliceValue=")
  expect(chip()?.textContent).toBe("Status: No value")
  await user.click(chip() as HTMLElement)
  expect(slice()).toEqual(["status", null])
})
