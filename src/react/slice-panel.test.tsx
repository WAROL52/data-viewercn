import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { act, Profiler } from "react"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { SlicePanel } from "./slice-panel.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do", color: "red" }, { value: "done" }], {
    label: "Status",
  }),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo" },
  { id: 2, title: "Cart", status: "todo" },
  { id: 3, title: "Idea", status: "" },
]

function show(search: string) {
  const adapter = createMemoryUrlAdapter(search)
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <SlicePanel />
    </Harness>,
  )
  return adapter
}
const panel = () => screen.getByRole("group", { name: "Status" })
const value = (name: RegExp) => within(panel()).getByRole("button", { name })

test("it lists the values of the sliced field with their counts", () => {
  show("slice=status")
  expect(
    within(panel())
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(["To do2", "done0", "No value1"])
})

test("a window that changes size resizes the panel without rendering it again", () => {
  let commits = 0
  render(
    <Profiler id="panel" onRender={() => commits++}>
      <Harness fields={fields} items={items} adapter={createMemoryUrlAdapter("slice=status")}>
        <SlicePanel />
      </Harness>
    </Profiler>,
  )
  const aside = document.querySelector<HTMLElement>('[data-slot="dv-slice"]') as HTMLElement
  const tall = window.innerHeight
  const before = commits
  act(() => {
    window.innerHeight = 500
    fireEvent(window, new Event("resize"))
  })
  expect(aside.style.height).toBe("484px")
  expect(commits).toBe(before)
  window.innerHeight = tall
})

test("it takes the height left in the window, and its values scroll in it", () => {
  show("slice=status")
  const aside = document.querySelector<HTMLElement>('[data-slot="dv-slice"]') as HTMLElement
  // jsdom lays nothing out: the panel starts at the top of a window 768px high.
  expect(aside.style.height).toBe("752px")
  const list = panel().closest('[data-slot="dv-slice-list"]') as HTMLElement
  expect(list.className).toContain("overflow-y-auto")
})

test("pressing a value shows its items, and pressing it again all of them", async () => {
  const adapter = show("slice=status")
  const user = userEvent.setup()
  await user.click(value(/To do/))
  expect(adapter.read().get("sliceValue")).toBe("todo")
  expect(value(/To do/).getAttribute("aria-pressed")).toBe("true")
  await user.click(value(/No value/))
  expect(adapter.read().get("sliceValue")).toBe("")
  await user.click(value(/No value/))
  expect(adapter.read().has("sliceValue")).toBe(false)
})

test("it closes, and there is nothing to show without a slice", async () => {
  const adapter = show("slice=status&sliceValue=todo")
  const user = userEvent.setup()
  await user.click(screen.getByRole("button", { name: "Stop slicing" }))
  expect(adapter.read().has("slice")).toBe(false)
  expect(screen.queryByRole("group") === null).toBe(true)
})

test("an agent presses a value", async () => {
  const adapter = show("slice=status")
  const agent = createAgent()
  const snapshot = JSON.stringify(await agent.snapshot())
  expect(snapshot).toContain("To do")
  await act(async () => {
    await userEvent.setup().click(value(/done/))
  })
  expect(adapter.read().get("sliceValue")).toBe("done")
})

test("the menu at the top changes the field", async () => {
  const adapter = show("slice=status&sliceValue=todo")
  const user = userEvent.setup()
  await user.click(screen.getByRole("button", { name: "Slice by: Status" }))
  expect(screen.queryByRole("menuitemradio", { name: "Title" }) === null).toBe(true)
  await user.click(await screen.findByRole("menuitemradio", { name: "Points" }))
  expect(adapter.read().get("slice")).toBe("points")
  expect(adapter.read().has("sliceValue")).toBe(false)
})
