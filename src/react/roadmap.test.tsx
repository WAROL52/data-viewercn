import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  team: field.select([{ value: "a" }, { value: "b" }]),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
}
const items = [
  { id: 1, title: "Login", team: "a", start: "2026-03-01", end: "2026-03-10" },
  { id: 2, title: "Cart", team: "b", start: "2026-03-12", end: "2026-03-20" },
  { id: 3, title: "Idea", team: "a", start: null, end: null },
]

test("scheduled items are bars with names and dates, and the others are listed apart", () => {
  render(
    <Harness fields={fields} items={items} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  const bar = screen.getByRole("group", { name: /^Login, Mar 1, 2026 – Mar 10, 2026$/ })
  expect(bar).toBeTruthy()
  expect(screen.getByRole("button", { name: "Idea" })).toBeTruthy()
})

test("choosing a zoom puts it in the URL", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  await user.click(screen.getByRole("button", { name: "Week" }))
  expect(adapter.read().get("zoom")).toBe("week")
})

test("moving a bar with the keyboard saves the new dates", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      today="2026-03-10"
      onItemChange={(item, patch) => void saved.push([item.id, patch])}
    >
      <RoadmapView />
    </Harness>,
  )
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowRight}")
  expect(saved).toEqual([[1, { start: "2026-03-02", end: "2026-03-11" }]])
})

test("deleting a bar unschedules its item, and grouped tracks change the group", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("group=team")}
      today="2026-03-10"
      onItemChange={(item, patch) => void saved.push([item.id, patch])}
    >
      <RoadmapView />
    </Harness>,
  )
  expect(screen.getByText("a")).toBeTruthy()
  screen.getByRole("group", { name: /^Cart/ }).focus()
  await user.keyboard("{Delete}")
  expect(saved).toEqual([[2, { start: null, end: null }]])
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowDown}")
  expect(saved[1]).toMatchObject([1, { team: "b" }])
})

test("an agent sets the dates of a bar, and a viewer without onItemChange keeps them", async () => {
  render(
    <Harness fields={fields} items={items} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  const agent = createAgent()
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Roadmap", action: "setDates", args: ["1", 20500, 20510] }],
    })
    expect(result.ok).toBe(false)
  })
})

test("without any date field there is nothing to schedule", () => {
  render(
    <Harness fields={{ title: field.text() }} items={[{ id: 1, title: "A" }]} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  expect(screen.getByRole("button", { name: "A" })).toBeTruthy()
})

test("a track without a value is named, today is hidden when out of range, and an unscheduled item opens", async () => {
  const adapter = createMemoryUrlAdapter("group=team")
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={[
        { id: 1, title: "Loose", team: null, start: "2026-03-01", end: "2026-03-02" },
        { id: 2, title: "Idea", team: "a", start: null, end: null },
      ]}
      adapter={adapter}
      today="2030-01-01"
    >
      <RoadmapView />
    </Harness>,
  )
  expect(screen.getByText("No value")).toBeTruthy()
  expect(document.querySelector(".dv-today")).toBeNull()
  await user.click(screen.getByRole("button", { name: "Idea" }))
  expect(adapter.read().get("item")).toBe("2")
})

test("when every item is scheduled there is no unscheduled list", () => {
  render(
    <Harness fields={fields} items={items.slice(0, 2)} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  expect(screen.queryByText("Not scheduled")).toBeNull()
})

test("pressing a bar opens its item", async () => {
  const adapter = createMemoryUrlAdapter()
  const user = userEvent.setup()
  render(
    <Harness fields={fields} items={items} adapter={adapter} today="2026-03-10">
      <RoadmapView />
    </Harness>,
  )
  await user.click(screen.getByRole("group", { name: /^Cart/ }))
  expect(adapter.read().get("item")).toBe("2")
})
