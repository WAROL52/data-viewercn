import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { TableView } from "./table.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  done: field.boolean({ label: "Done" }),
  due: field.date({ label: "Due" }),
}
const many = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}` }))

// jsdom lays nothing out: give the table a height, and let it scroll.
const saved: [string, PropertyDescriptor | undefined][] = []
beforeEach(() => {
  for (const key of ["clientHeight", "scrollHeight", "scrollTo"])
    saved.push([key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)])
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return (this as HTMLElement).dataset.slot === "table" ? 370 : 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => 37 * 501,
  })
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, to: ScrollToOptions) {
      this.scrollTop = to.top ?? 0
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

const show = () =>
  render(
    <Harness fields={fields} items={many} adapter={createMemoryUrlAdapter()}>
      <TableView />
    </Harness>,
  )
const rows = () => screen.getAllByRole("row").length

test("only the rows in view are rendered, and the grid still says how many there are", async () => {
  show()
  const grid = screen.getByRole("grid")
  expect(grid.getAttribute("aria-rowcount")).toBe("501")
  expect(rows()).toBeLessThan(40)
  expect(screen.queryByText("Item 500") === null).toBe(true)
  await act(async () => {
    grid.scrollTop = 37 * 300
    fireEvent.scroll(grid)
    await new Promise((done) => setTimeout(done, 50))
  })
  const row = screen.getByText("Item 300").closest("[role=row]")
  expect(row?.getAttribute("aria-rowindex")).toBe("301")
  expect(screen.queryByText("Item 1") === null).toBe(true)
  expect(rows()).toBeLessThan(40)
})

test("the keyboard reaches a row that was not rendered", async () => {
  const user = userEvent.setup()
  show()
  await user.click(screen.getByRole("gridcell", { name: "Item 1" }))
  await user.keyboard("{Control>}{End}{/Control}")
  await act(() => new Promise((done) => setTimeout(done, 50)))
  expect(document.activeElement?.querySelector("button")?.getAttribute("aria-label")).toBe(
    "Actions for item 500",
  )
  await user.keyboard("{Control>}{Home}{/Control}{ArrowDown}")
  await act(() => new Promise((done) => setTimeout(done, 50)))
  expect(document.activeElement?.textContent).toBe("Item 1")
})

test("the name of a group stays rendered however far its rows go", async () => {
  const items = many.map((item, i) => ({ ...item, done: i < 400 }))
  render(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("group=done")}>
      <TableView />
    </Harness>,
  )
  const grid = screen.getByRole("grid")
  await act(async () => {
    grid.scrollTop = 37 * 200
    fireEvent.scroll(grid)
    await new Promise((done) => setTimeout(done, 50))
  })
  expect(screen.queryByText("Item 1") === null).toBe(true)
  expect(screen.getAllByRole("rowheader").length).toBe(2)
  expect(rows()).toBeLessThan(40)
})

test("a group left behind gives way to the next, and the keyboard brings it back", async () => {
  const user = userEvent.setup()
  const items = many.map((item, i) => ({ ...item, done: i < 100 }))
  render(
    <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("group=done")}>
      <TableView />
    </Harness>,
  )
  const grid = screen.getByRole("grid")
  const headers = () => screen.getAllByRole("rowheader")
  const passed = () => headers().map((h) => h.closest("[role=row]")?.hasAttribute("data-passed"))
  const scroll = (top: number) =>
    act(async () => {
      grid.scrollTop = top
      fireEvent.scroll(grid)
      await new Promise((done) => setTimeout(done, 50))
    })
  await scroll(37 * 450)
  expect(passed()).toEqual([true, false])
  await user.click(headers()[1] as HTMLElement)
  await user.keyboard("{Control>}{Home}{/Control}{ArrowDown}")
  await act(() => new Promise((done) => setTimeout(done, 50)))
  expect(document.activeElement === headers()[0]).toBe(true)
  expect(passed()).toEqual([false, false])
})

test("a filter that leaves few rows shows them all", async () => {
  const adapter = createMemoryUrlAdapter()
  render(
    <Harness fields={fields} items={many} adapter={adapter}>
      <TableView />
    </Harness>,
  )
  act(() => adapter.write(new URLSearchParams("q=Item%20499"), "push"))
  expect(screen.getByText("Item 499")).toBeTruthy()
  expect(rows()).toBe(2)
})

test("on the server the first rows are rendered", () => {
  const html = renderToString(
    <Harness fields={fields} items={many} adapter={createMemoryUrlAdapter()}>
      <TableView />
    </Harness>,
  )
  expect(html.match(/role="row"/g)?.length).toBe(51)
})

test("the table takes the height left in the window, and never less than a few rows", () => {
  show()
  const grid = screen.getByRole("grid")
  expect(grid.style.height).toBe(`${window.innerHeight - 16}px`)
  const tall = window.innerHeight
  act(() => {
    window.innerHeight = 200
    fireEvent(window, new Event("resize"))
  })
  expect(grid.style.height).toBe("256px")
  window.innerHeight = tall
})
