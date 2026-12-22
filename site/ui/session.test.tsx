import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { encodeShare } from "../builder/share"
import { effective, INITIAL, restore, serialize, setData, setValue } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Builder } from "./builder"

beforeEach(() => localStorage.clear())
afterEach(() => {
  history.replaceState(null, "", "/")
  vi.restoreAllMocks()
})

const stored = () => restore(localStorage.getItem(STORAGE_KEY))
const primary = () => effective(stored(), "primary", "light")
const bar = () => within(screen.getByRole("group", { name: "Configuration" }))
const button = (name: string) => bar().getByRole<HTMLButtonElement>("button", { name })
const said = () => screen.getByRole("status", { name: "Messages" }).textContent
type User = ReturnType<typeof userEvent.setup>
const menu = async (user: User, item: string) => {
  await user.click(button("Menu"))
  await user.click(await screen.findByRole("menuitem", { name: item }))
}
const show = async () => {
  const user = userEvent.setup()
  await act(async () => void render(<Builder previewSrc="about:blank" />))
  return user
}
const preset = async (user: User, name: string) => {
  await menu(user, "Préréglages")
  await user.click(await screen.findByRole("menuitem", { name }))
}
const red = setValue(INITIAL, "primary", "light", "#ff0000")

describe("undo and redo", () => {
  it("go back and forth, by button and by keyboard", async () => {
    const user = await show()
    expect(button("Annuler").disabled).toBe(true)
    await preset(user, "Accent bleu")
    expect(primary()).toBe("#1d4ed8")
    expect(said()).toContain("Accent bleu")
    await user.click(button("Annuler"))
    expect(primary()).toBe(effective(INITIAL, "primary", "light"))
    await user.click(button("Rétablir"))
    expect(primary()).toBe("#1d4ed8")
    await user.keyboard("{Control>}z{/Control}")
    expect(button("Annuler").disabled).toBe(true)
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}")
    expect(primary()).toBe("#1d4ed8")
    await user.keyboard("{Meta>}z{/Meta}")
    await user.keyboard("{Control>}y{/Control}")
    expect(primary()).toBe("#1d4ed8")
  })

  it("leave a text field its own", async () => {
    const user = await show()
    await preset(user, "Accent bleu")
    await user.click(screen.getByRole("button", { name: /^Réglages fins/ }))
    await user.click(screen.getByRole("textbox", { name: "Couleur principale" }))
    await user.keyboard("{Control>}z{/Control}")
    expect(primary()).toBe("#1d4ed8")
  })

  it("bring back what a reset took", async () => {
    const user = await show()
    await preset(user, "Accent vert")
    await menu(user, "Tout réinitialiser")
    expect(stored()).toEqual(INITIAL)
    await user.click(button("Annuler"))
    expect(primary()).toBe("#15803d")
  })
})

describe("the share link", () => {
  it("is copied", async () => {
    const user = await show()
    await preset(user, "Accent violet")
    await menu(user, "Copier le lien")
    await waitFor(() => expect(said()).toContain("Lien copié"))
    expect(await navigator.clipboard.readText()).toContain("#p=d")
  })

  it("says when it can't be copied", async () => {
    const user = await show()
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("no"))
    await menu(user, "Copier le lien")
    await waitFor(() => expect(said()).toContain("Copie impossible"))
  })

  it("is loaded on arriving, keeping the rows kept here, and can be undone", async () => {
    const fields = { name: { type: "text" as const } }
    const mine = setData(INITIAL, { fields, sample: [{ id: 1, name: "Ada" }] })
    localStorage.setItem(STORAGE_KEY, serialize(mine))
    const link = await encodeShare(setData(red, { fields, sample: [] }))
    history.replaceState(null, "", `/#s=${link}`)
    const user = await show()
    await waitFor(() => expect(primary()).toBe("#ff0000"))
    expect(stored().data?.sample).toHaveLength(1)
    expect(location.hash).toBe("")
    expect(said()).toContain("lien chargée")
    await user.click(button("Annuler"))
    expect(primary()).toBe(effective(INITIAL, "primary", "light"))
  })

  it("is loaded when pasted in the same tab, and a broken one says so", async () => {
    await show()
    const go = async (hash: string) => {
      history.replaceState(null, "", hash)
      await act(async () => void window.dispatchEvent(new HashChangeEvent("hashchange")))
    }
    await go(`/#s=${await encodeShare(red)}`)
    await waitFor(() => expect(primary()).toBe("#ff0000"))
    await go("/#s=nonsense")
    await waitFor(() => expect(said()).toContain("illisible"))
    expect(primary()).toBe("#ff0000")
    await go("/#top")
    expect(location.hash).toBe("#top")
  })
})

describe("files", () => {
  it("are written with the whole configuration", async () => {
    const clicked: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this)
    })
    const user = await show()
    await preset(user, "Accent bleu")
    await menu(user, "Exporter")
    expect(clicked[0]?.download).toBe("data-viewercn-builder.json")
    expect(decodeURIComponent(clicked[0]?.href ?? "")).toContain("#1d4ed8")
  })

  it("are read back, and refused when they aren't one", async () => {
    const user = await show()
    const input = bar().getByLabelText<HTMLInputElement>("Importer un fichier")
    const opened = vi.spyOn(input, "click")
    await menu(user, "Importer")
    expect(opened).toHaveBeenCalled()
    const choose = async (text: string) => {
      await act(async () => {
        fireEvent.change(input, { target: { files: [new File([text], "c.json")] } })
      })
    }
    await choose(serialize(red))
    await waitFor(() => expect(primary()).toBe("#ff0000"))
    await choose("nothing")
    await waitFor(() => expect(said()).toContain("illisible"))
    await act(async () => void fireEvent.change(input, { target: { files: [] } }))
    expect(primary()).toBe("#ff0000")
  })
})

describe("a link with a preset code", () => {
  it("is opened over what is here, and a broken one says so", async () => {
    await show()
    const go = async (hash: string) => {
      history.replaceState(null, "", hash)
      await act(async () => void window.dispatchEvent(new HashChangeEvent("hashchange")))
    }
    await go("/#p=d1")
    await waitFor(() => expect(stored().choices.style).toBe("vega"))
    await go("/#p=z9")
    await waitFor(() => expect(said()).toContain("illisible"))
    expect(stored().choices.style).toBe("vega")
  })
})
