import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { LiveCode } from "./live-code"

describe("LiveCode", () => {
  it("shows the text at once, then colors it", async () => {
    const { container } = render(<LiveCode code=":root {}" lang="css" label="Copier le CSS" />)
    expect(container.querySelector("pre")?.textContent).toBe(":root {}")
    await waitFor(() => expect(container.querySelector("pre.shiki") === null).toBe(false))
    expect(screen.getByRole("button", { name: "Copier le CSS" }).textContent).toBe("Copier")
  })

  it("never shows the colors of a text that is gone", async () => {
    const { container, rerender, unmount } = render(<LiveCode code="a" lang="ts" />)
    await waitFor(() => expect(container.querySelector("pre.shiki") === null).toBe(false))
    rerender(<LiveCode code="b" lang="ts" />)
    expect(container.querySelector("pre")?.textContent).toBe("b")
    await waitFor(() => expect(container.querySelector("pre.shiki")?.textContent).toBe("b"))
    unmount()
  })

  it("stays plain when the highlighter can't be loaded", async () => {
    const error = vi.fn(() => Promise.reject(new Error("offline")))
    const { container } = render(<LiveCode code="a" lang="ts" load={error} />)
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(container.querySelector("pre")?.textContent).toBe("a")
  })
})
