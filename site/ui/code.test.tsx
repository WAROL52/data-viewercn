import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { act } from "react"
import { describe, expect, it, vi } from "vitest"
import { Code } from "./code"
import { CodeBlock } from "./code-block"

describe("CodeBlock", () => {
  it("shows the text as it is until something colors it, in a block reached by the keyboard", () => {
    const { container } = render(<CodeBlock code="a < b" />)
    expect(container.querySelector("pre")?.textContent).toBe("a < b")
    expect(container.querySelector("pre")?.tabIndex).toBe(0)
  })

  it("copies the raw text and says so, then offers to copy again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <CodeBlock code="pnpm i">
        <pre>
          <span>pnpm</span> <span>i</span>
        </pre>
      </CodeBlock>,
    )
    await user.click(screen.getByRole("button", { name: "Copier" }))
    expect(await navigator.clipboard.readText()).toBe("pnpm i")
    expect(screen.getByRole("button").textContent).toBe("Copié")
    expect(screen.getByRole("button").querySelector('[aria-live="polite"]') === null).toBe(false)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(screen.getByRole("button").textContent).toBe("Copier")
    vi.useRealTimers()
  })

  it("says when the browser refuses the clipboard", async () => {
    vi.spyOn(navigator, "clipboard", "get").mockReturnValue({
      writeText: () => Promise.reject(new Error("denied")),
    } as unknown as Clipboard)
    render(<CodeBlock code="x" label="Copier le CSS" />)
    fireEvent.click(screen.getByRole("button", { name: "Copier le CSS" }))
    expect((await screen.findByText("Copie impossible")) === null).toBe(false)
    vi.restoreAllMocks()
  })
})

describe("Code", () => {
  it("is colored before it reaches the browser", async () => {
    const { container } = render(await Code({ lang: "css", children: ":root { --a: red; }" }))
    expect(container.querySelector("pre.shiki span[style]") === null).toBe(false)
    expect(container.querySelector("pre")?.textContent).toBe(":root { --a: red; }")
  })

  it("is TSX unless said otherwise", async () => {
    const { container } = render(await Code({ children: "<A />" }))
    expect(container.querySelector("pre.shiki") === null).toBe(false)
  })
})
