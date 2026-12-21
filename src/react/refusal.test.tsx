import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { expect, test } from "vitest"
import { defaultDashboard } from "../model/dashboard"
import { field } from "../model/fields"
import { ItemDetail } from "./detail"
import { Harness } from "./harness"
import { Layouts } from "./layouts"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
}
const items = [
  { id: 1, title: "Login", status: "todo" },
  { id: 2, title: "Cart", status: "todo" },
  { id: 3, title: "Idea", status: "todo" },
]
const SEP = String.fromCharCode(31)

function Board({ answer }: { answer: () => string | undefined }) {
  const [all, setAll] = useState(items)
  return (
    <Harness
      fields={fields}
      items={all}
      search="layout=board"
      // The change is made; what the server says of it comes after.
      onItemChange={(item, patch) => {
        setAll((rows) => rows.map((row) => (row.id === item.id ? { ...row, ...patch } : row)))
        return answer()
      }}
    >
      <Layouts dashboard={defaultDashboard()} onDashboardChange={() => {}} />
    </Harness>
  )
}
const move = (id: string) =>
  act(async () => {
    await createAgent().act({
      steps: [{ ref: "Board", action: "move", args: [id, `${SEP}done`, 0] }],
    })
  })

test("a change a gesture made and the server refused is said above the view, until closed", async () => {
  const user = userEvent.setup()
  let answer: string | undefined = "Not yours to move"
  render(<Board answer={() => answer} />)
  await move("1")
  const refusal = () => document.querySelector('[data-slot="dv-refusal"]')
  await waitFor(() => expect(refusal()?.textContent).toContain("Not saved: Not yours to move"))
  await user.click(screen.getByRole("button", { name: "Close" }))
  expect(refusal() === null).toBe(true)
  // A change that goes through leaves nothing behind.
  await move("2")
  await waitFor(() => expect(refusal() === null).toBe(false))
  answer = undefined
  await move("3")
  await waitFor(() => expect(refusal() === null).toBe(true))
})

test("a callback that throws is a change that failed, and says so", async () => {
  render(
    <Harness
      fields={fields}
      items={items}
      search="layout=board"
      onItemChange={() => {
        throw new Error("down")
      }}
    >
      <Layouts dashboard={defaultDashboard()} onDashboardChange={() => {}} />
    </Harness>,
  )
  await move("1")
  await waitFor(() =>
    expect(document.querySelector('[data-slot="dv-refusal"]')?.textContent).toContain(
      "Not saved: The change could not be saved.",
    ),
  )
})

test("a field of fixed values offers them while it is typed in", async () => {
  render(
    <Harness fields={fields} items={items} search="item=1" onItemChange={() => undefined}>
      <ItemDetail />
    </Harness>,
  )
  await screen.findByText("Login")
  const input = document.querySelector("input[list]") as HTMLElement
  expect(input.getAttribute("aria-label")).toBe("Edit status")
  const list = document.getElementById(input.getAttribute("list") as string)
  expect([...(list?.querySelectorAll("option") ?? [])].map((o) => o.getAttribute("value"))).toEqual(
    ["To do", "done"],
  )
  // A free field has none.
  expect(screen.getByRole("textbox", { name: "Edit Title" }).hasAttribute("list")).toBe(false)
})
