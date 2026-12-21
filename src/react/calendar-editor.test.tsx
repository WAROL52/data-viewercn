import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, test } from "vitest"
import type { Calendar } from "../model/calendar.ts"
import { field, type Item } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { ItemDetail } from "./detail.tsx"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"
import { TableView } from "./table.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  due: field.date({ label: "Due" }),
}
const items = [{ id: 1, title: "Login", due: "2026-03-09" }]

function Editable({ seen }: { seen: Calendar[] }) {
  const [calendar, setCalendar] = useState<Calendar>([{ weekday: 0, kind: "disabled" }])
  return (
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("")}
      today="2026-03-10"
      calendar={calendar}
      onCalendarChange={(next) => {
        seen.push(next)
        setCalendar(next)
      }}
    >
      <RoadmapView />
    </Harness>
  )
}

test("days are added and removed from the roadmap's calendar", async () => {
  const seen: Calendar[] = []
  const user = userEvent.setup()
  render(<Editable seen={seen} />)
  await user.click(screen.getByRole("button", { name: "Calendar" }))
  const dialog = await screen.findByRole("dialog", { name: "Calendar" })
  const inside = within(dialog)
  expect(inside.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    "Unavailable: Sunday",
  ])
  const add = inside.getByRole("button", { name: "Add" })
  await user.click(add)
  expect(inside.getByRole("alert").textContent).toMatch(/Give a date/)
  expect(seen).toEqual([])
  await user.click(inside.getByRole("button", { name: "Special day" }))
  await user.click(inside.getByRole("button", { name: "Holiday" }))
  await user.type(inside.getByRole("textbox", { name: "Name" }), "Spring break")
  fireEvent.change(inside.getByLabelText("Date"), { target: { value: "2026-03-18" } })
  fireEvent.change(inside.getByLabelText("Last day"), { target: { value: "2026-03-20" } })
  await user.click(add)
  expect(seen.at(-1)?.[1]).toEqual({
    kind: "holiday",
    label: "Spring break",
    date: "2026-03-18",
    until: "2026-03-20",
  })
  expect(inside.queryByRole("alert") === null).toBe(true)
  // A repeated entry has no last day to ask for; adding one twice keeps one.
  await user.click(inside.getByRole("button", { name: "Every year" }))
  expect(inside.queryByLabelText("Last day") === null).toBe(true)
  for (let i = 0; i < 2; i++) {
    fireEvent.change(inside.getByLabelText("Date"), { target: { value: "2026-05-01" } })
    await user.click(add)
  }
  expect(seen.at(-1)).toHaveLength(3)
  const remove = inside.getByRole("button", { name: "Remove Holiday, Spring break" })
  expect(remove.getAttribute("data-agent-confirm")).toMatch(/^Remove Holiday, Spring break: /)
  await user.click(remove)
  await user.click(await screen.findByRole("button", { name: "Delete" }))
  await waitFor(() => expect(seen.at(-1)).toHaveLength(2))
  await user.click(inside.getByRole("button", { name: "Close" }))
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
})

test("without onCalendarChange there is nothing to edit", () => {
  render(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("")} calendar={[]}>
      <RoadmapView />
    </Harness>,
  )
  expect(screen.queryByRole("button", { name: "Calendar" }) === null).toBe(true)
})

test("the table and the detail refuse a date on a disabled day", async () => {
  const saved: unknown[] = []
  const user = userEvent.setup()
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("item=1")}
      calendar={[{ date: "2026-03-12", kind: "disabled" }]}
      onItemChange={(_: Item, patch: object) => void saved.push(patch)}
    >
      <TableView />
      <ItemDetail />
    </Harness>,
  )
  const input = await screen.findByRole("textbox", { name: "Edit Due" })
  await user.clear(input)
  await user.type(input, "2026-03-12{Enter}")
  expect((await screen.findByRole("alert")).textContent).toBe("Mar 12, 2026 is unavailable")
  await user.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog") === null).toBe(true))
  const cell = screen.getByRole("gridcell", { name: /2026/ })
  await user.click(cell)
  await user.keyboard("{F2}")
  const editor = await screen.findByRole("textbox")
  await user.clear(editor)
  await user.type(editor, "2026-03-12{Enter}")
  expect(await screen.findByText("Mar 12, 2026 is unavailable")).toBeTruthy()
  expect(saved).toEqual([])
})
