import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import type { Calendar } from "../model/calendar.ts"
import { field, type Item } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
}
const items = [
  { id: 1, title: "Login", start: "2026-03-01", end: "2026-03-10" },
  { id: 2, title: "Idea", start: null, end: null },
]
const calendar: Calendar = [
  { weekday: 0, kind: "holiday" },
  { date: "05-01", kind: "holiday", label: "Labour Day" },
  { date: "2026-03-18", kind: "special", label: "Release" },
  { date: "2026-03-10", until: "2026-03-12", kind: "disabled", label: "Office closed" },
]

function setup(days: Calendar = calendar) {
  const saved: unknown[] = []
  render(
    <Harness
      fields={fields}
      items={items}
      adapter={createMemoryUrlAdapter("")}
      today="2026-03-10"
      calendar={days}
      onItemChange={(item: Item, patch: object) => void saved.push([item.id, patch])}
    >
      <RoadmapView />
    </Harness>,
  )
  return { saved, user: userEvent.setup() }
}

const days = (kind: string) => [...document.querySelectorAll<HTMLElement>(`[data-day=${kind}]`)]

test("marked days are drawn on the scale and down the timeline, and listed for screen readers", () => {
  setup()
  for (const kind of ["holiday", "special", "disabled"])
    expect(days(kind).length).toBeGreaterThan(0)
  expect(days("special").map((e) => e.title)).toContain("Special day, Mar 18, 2026: Release")
  expect(days("holiday").map((e) => e.title)).toContain("Holiday, Mar 15, 2026")
  const list = screen.getByRole("list", { name: "Calendar" })
  expect([...list.children].map((li) => li.textContent)).toEqual([
    "Holiday: Sunday",
    "Holiday, Labour Day: May 1",
    "Special day, Release: Mar 18, 2026",
    "Unavailable, Office closed: Mar 10, 2026 – Mar 12, 2026",
  ])
})

test("a bar moved onto disabled days goes on to the next open ones", async () => {
  const { saved, user } = setup()
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowRight}")
  expect(saved).toEqual([[1, { start: "2026-03-04", end: "2026-03-13" }]])
})

test("with nowhere to go, the bar stays", async () => {
  const { saved, user } = setup([{ date: "2026-03-10", until: "2028-12-31", kind: "disabled" }])
  screen.getByRole("group", { name: /^Login/ }).focus()
  await user.keyboard("{ArrowRight}")
  await user.click(screen.getByRole("button", { name: "Set the dates of Idea" }))
  expect(saved).toEqual([])
})

test("an item without dates is never given a disabled day", async () => {
  const { saved, user } = setup()
  await user.click(screen.getByRole("button", { name: "Set the dates of Idea" }))
  expect(saved).toEqual([[2, { start: "2026-03-13", end: "2026-03-13" }]])
  const track = document.querySelectorAll<HTMLElement>(
    "[data-slot=roadmap-track]",
  )[1] as HTMLElement
  const ghost = track.querySelector("[data-slot=dv-ghost]") as HTMLElement
  // Put the pointer in the middle of a day of the scale.
  const total =
    Number.parseFloat(
      (document.querySelector("[data-slot=roadmap]") as HTMLElement).style.getPropertyValue(
        "--dv-width",
      ),
    ) / 40
  track.getBoundingClientRect = () => new DOMRect(0, 0, total * 10, 36)
  const first = Date.parse("2025-11-01") / 86_400_000
  const x = (iso: string) => (Date.parse(iso) / 86_400_000 - first) * 10 + 5
  fireEvent.pointerMove(track, { clientX: x("2026-03-11") })
  expect(ghost.textContent).toBe("Mar 11, 2026 is unavailable")
  const press = { button: 0, pointerId: 1, pointerType: "mouse", clientX: x("2026-03-11") }
  fireEvent.pointerDown(track, press)
  fireEvent.pointerUp(document, press)
  expect(saved).toHaveLength(1)
  fireEvent.pointerMove(track, { clientX: x("2026-03-18") })
  expect(ghost.textContent).toBe("Add to Mar 18, 2026")
})
