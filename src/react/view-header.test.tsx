import { render, screen } from "@testing-library/react"
import { StarIcon } from "lucide-react"
import { expect, test } from "vitest"
import { ViewHeader } from "./view-header.tsx"

test("the header shows the title with a lock, and the app's tools after it", () => {
  render(
    <ViewHeader title="My project">
      <button type="button">Insights</button>
    </ViewHeader>,
  )
  const heading = screen.getByRole("heading", { name: "My project" })
  expect(heading.querySelector("svg")?.classList.contains("lucide-lock")).toBe(true)
  expect(screen.queryByRole("button", { name: "Insights" }) === null).toBe(false)
})

test("the icon can be changed, and there is no tool area without tools", () => {
  const { container } = render(<ViewHeader title="My project" icon={StarIcon} />)
  expect(container.querySelector("svg")?.classList.contains("lucide-star")).toBe(true)
  expect(container.querySelector("header")?.children).toHaveLength(1)
})
