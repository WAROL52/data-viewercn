import { afterEach, describe, expect, it } from "vitest"
import { keepsEscape } from "./popups"

const press = () => {
  const taken = { canceled: false, propagated: false }
  return {
    taken,
    details: {
      reason: "escape-key" as string,
      event: new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
      cancel: () => {
        taken.canceled = true
      },
      allowPropagation: () => {
        taken.propagated = true
      },
    },
  }
}

/** jsdom matches no `:popover-open`: the popup is told by the page it is in. */
const page = (open: string[]) => ({
  querySelector: (selector: string) =>
    open.some((one) => selector.includes(one)) ? document.body : null,
})

describe("keepsEscape", () => {
  afterEach(() => document.body.replaceChildren())

  it.each(['-content"]:popover-open', '-backdrop"]:popover-open', "dialog["])(
    "leaves the key to an open popup (%s)",
    (kind) => {
      const { details, taken } = press()
      expect(keepsEscape(details, page([kind]))).toBe(true)
      expect(taken).toEqual({ canceled: true, propagated: true })
    },
  )

  it("keeps the dialog for the whole of one key press, asked twice", () => {
    // Base UI asks from the popup, then from the document: the popup of the view is closed between.
    const { details } = press()
    expect(keepsEscape(details, page(['-content"]:popover-open']))).toBe(true)
    expect(keepsEscape(details, page([]))).toBe(true)
    expect(keepsEscape(press().details, page([]))).toBe(false)
  })

  it("keeps the dialog for a key something inside has already taken", () => {
    const { details } = press()
    details.event.preventDefault()
    expect(keepsEscape(details, page([]))).toBe(true)
  })

  it("lets the dialog close when no popup of a view is open", () => {
    const { details, taken } = press()
    expect(keepsEscape(details, page([]))).toBe(false)
    expect(taken).toEqual({ canceled: false, propagated: false })
  })

  it("has nothing to say of another reason to close", () => {
    const { details, taken } = press()
    details.reason = "close-press"
    expect(keepsEscape(details, page([":popover-open"]))).toBe(false)
    expect(taken.canceled).toBe(false)
  })

  it("looks into the document by default", () => {
    const real = document.querySelector.bind(document)
    const asked: string[] = []
    document.querySelector = ((selector: string) => {
      asked.push(selector)
      return null
    }) as typeof document.querySelector
    try {
      expect(keepsEscape(press().details)).toBe(false)
      expect(asked[0]).toContain("-content")
    } finally {
      document.querySelector = real
    }
  })
})
