import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { RoadmapView } from "./roadmap.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  team: field.select([{ value: "a" }, { value: "b" }]),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
  due: field.date({ label: "Due" }),
}
const many = Array.from({ length: 500 }, (_, i) => ({
  id: i + 1,
  title: `Item ${i + 1}`,
  team: i < 400 ? "a" : "b",
  start: "2026-03-02",
  end: "2026-03-06",
  due: i === 299 ? "2026-03-12" : i === 1 ? "2026-03-09" : null,
}))

// jsdom lays nothing out: give the roadmap a height, and let it scroll.
const saved: [string, PropertyDescriptor | undefined][] = []
beforeEach(() => {
  for (const key of ["clientHeight", "scrollHeight", "scrollTo"])
    saved.push([key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)])
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return (this as HTMLElement).dataset.slot === "roadmap" ? 360 : 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => 36 * 501,
  })
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, to: ScrollToOptions) {
      this.scrollTop = to.top ?? this.scrollTop
      fireEvent.scroll(this)
    },
  })
})
afterEach(() => {
  for (const [key, descriptor] of saved.splice(0)) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]
  }
})

const view = (query = "") => (
  <Harness
    fields={fields}
    items={many}
    adapter={createMemoryUrlAdapter(`layout=roadmap&${query}`)}
    today="2026-03-10"
  >
    <RoadmapView />
  </Harness>
)
const chart = () => document.querySelector("[data-slot=roadmap]") as HTMLElement
const rows = () => document.querySelectorAll(".dv-gantt-row").length
const title = (name: string) => screen.queryByRole("button", { name })
const settle = () => new Promise((done) => setTimeout(done, 50))
const scroll = (top: number) =>
  act(async () => {
    chart().scrollTop = top
    fireEvent.scroll(chart())
    await settle()
  })

test("only the rows in view are rendered, and they keep their number", async () => {
  render(view())
  expect(rows()).toBeLessThan(40)
  expect(title("Item 500") === null).toBe(true)
  await scroll(36 * 300)
  const row = title("Item 300")?.closest(".dv-gantt-row")
  expect(row?.querySelector(".dv-gantt-number")?.textContent).toBe("300")
  expect(title("Item 1") === null).toBe(true)
  expect(rows()).toBeLessThan(40)
})

test("the name of every group stays, however far its rows are", async () => {
  render(view("group=team"))
  expect(document.querySelectorAll(".dv-lane-head").length).toBe(2)
  await scroll(36 * 200)
  expect(title("Item 1") === null).toBe(true)
  expect(document.querySelectorAll(".dv-lane-head").length).toBe(2)
  expect(rows()).toBeLessThan(40)
})

test("the row with the focus stays, so scrolling away does not drop it", async () => {
  const user = userEvent.setup()
  render(view())
  await user.click(title("Item 2") as HTMLElement)
  await scroll(36 * 300)
  expect(document.activeElement?.textContent).toBe("Item 2")
})

test("a marker reaches a row that was not rendered", async () => {
  const user = userEvent.setup()
  render(view("markers=due"))
  expect(title("Item 300") === null).toBe(true)
  await user.click(screen.getByRole("button", { name: /^Due, Mar 12, 2026: Item 300$/ }))
  await act(settle)
  expect(title("Item 300")?.closest(".dv-gantt-row")?.hasAttribute("data-found")).toBe(true)
})

test("the card of a marker says which way a row that was not rendered is", async () => {
  const user = userEvent.setup()
  render(view("markers=due"))
  const hover = (name: RegExp) => user.hover(screen.getByRole("button", { name }))
  await hover(/Item 300$/)
  expect(await screen.findByRole("button", { name: "Item 300, below" })).toBeTruthy()
  await user.keyboard("{Escape}")
  await scroll(36 * 450)
  await hover(/Item 2$/)
  expect(await screen.findByRole("button", { name: "Item 2, above" })).toBeTruthy()
})

test("on the server the first rows are rendered", () => {
  const html = renderToString(view())
  expect(html.match(/class="dv-gantt-row"/g)?.length).toBeLessThan(40)
})
