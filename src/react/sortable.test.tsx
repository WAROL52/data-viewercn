import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"
import { field } from "../model/fields.ts"
import { createMemoryUrlAdapter } from "../model/url-adapter.ts"
import { Harness } from "./harness.tsx"
import { TableView } from "./table.tsx"
import { Toolbar } from "./toolbar.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  labels: field.text({ label: "Labels", sortable: false }),
}
const items = [{ id: 1, title: "a", labels: ["ui", "data"] }]

test("a field that can't be sorted on offers no sort", async () => {
  const user = userEvent.setup()
  const adapter = createMemoryUrlAdapter()
  render(
    <Harness fields={fields} items={items} adapter={adapter}>
      <Toolbar />
      <TableView />
    </Harness>,
  )
  await user.click(screen.getByRole("columnheader", { name: "Labels" }))
  expect(adapter.read().toString()).not.toContain("sort")

  await user.click(screen.getByRole("button", { name: "Labels column options" }))
  expect(screen.queryByRole("menuitemcheckbox", { name: /Sort ascending/ }) === null).toBe(true)
  expect(screen.queryByRole("menuitem", { name: /Sort ascending/ }) === null).toBe(true)
})
