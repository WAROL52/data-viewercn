import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { readyMessage } from "../builder/protocol"
import { restore } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Builder } from "./builder"

beforeEach(() => localStorage.clear())

const stored = () => restore(localStorage.getItem(STORAGE_KEY))
const show = async () => {
  const user = userEvent.setup()
  await act(async () => void render(<Builder previewSrc="about:blank" />))
  return user
}
const openPanel = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }))
type User = ReturnType<typeof userEvent.setup>
/** What Get Code holds: opened, read, closed again, as the dialog is modal. */
const withCode = async <T,>(user: User, read: (result: HTMLElement) => T | Promise<T>) => {
  await user.click(screen.getByRole("button", { name: "Get Code" }))
  const value = await read(screen.getByRole("region", { name: "Résultat" }))
  await user.click(screen.getByRole("button", { name: "Fermer" }))
  return value
}
const css = (user: User) =>
  withCode(user, (result) => result.querySelector("pre")?.textContent ?? "")
const fine = async () => {
  const user = await show()
  await openPanel(user, "Réglages fins")
  return user
}

describe("the theme", () => {
  it("writes the CSS of what is changed, keeps it, and puts it back", async () => {
    const user = await fine()
    expect(await css(user)).toBe("")
    const primary = screen.getByRole("textbox", { name: "Couleur principale" })
    await user.clear(primary)
    await user.type(primary, "#0969da")
    expect(await css(user)).toContain("--primary: #0969da;")
    expect(stored().values.light).toEqual({ primary: "#0969da" })
    await user.click(screen.getByRole("button", { name: "Remettre : Couleur principale" }))
    expect(await css(user)).toBe("")
  })

  it("keeps what is being typed until it can be a value, and shows the value again on leaving", async () => {
    const user = await fine()
    const primary = screen.getByRole<HTMLInputElement>("textbox", { name: "Couleur principale" })
    await user.clear(primary)
    await user.type(primary, "rgb(1 2 3")
    expect(primary.value).toBe("rgb(1 2 3")
    await user.tab()
    expect(primary.value).not.toBe("rgb(1 2 3")
  })

  it("picks a color with the system's picker", async () => {
    await fine()
    const picker = screen.getByLabelText("Couleur principale : pipette")
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
      set?.call(picker, "#ff0000")
      picker.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(stored().values.light.primary).toBe("#ff0000")
  })

  it("edits the mode that is shown", async () => {
    const user = await fine()
    await user.click(screen.getByRole("radio", { name: "Sombre" }))
    const primary = screen.getByRole("textbox", { name: "Couleur principale" })
    await user.clear(primary)
    await user.type(primary, "#ff0000")
    expect(stored().values.dark).toEqual({ primary: "#ff0000" })
    expect(await css(user)).toContain(".dark {")
    const media = await withCode(user, async (result) => {
      await user.click(within(result).getByRole("radio", { name: "Préférence du système" }))
      return result.querySelector("pre")?.textContent
    })
    expect(media).toContain("prefers-color-scheme: dark")
  })

  it("sets a length with its slider, and a font from the list", async () => {
    const user = await fine()
    expect(screen.queryByLabelText("Arrondis : curseur") === null).toBe(true)
    await user.click(screen.getByText("Police et arrondis"))
    await screen.findByLabelText("Arrondis : curseur")
    // Closed again, then reopened: what was drawn stays.
    await user.click(screen.getByText("Police et arrondis"))
    expect(screen.queryByLabelText("Arrondis : curseur") === null).toBe(false)
    await user.click(screen.getByText("Police et arrondis"))
    await act(async () => {
      const slider = screen.getByLabelText("Arrondis : curseur")
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
      set?.call(slider, "0")
      slider.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await user.selectOptions(screen.getByRole("combobox", { name: "Police : liste" }), "Serif")
    expect(await css(user)).toContain("--radius: 0rem;")
    expect(await css(user)).toContain("font-family: Georgia")
  })

  it("warns of a contrast that doesn't pass, beside the setting and in all", async () => {
    const user = await fine()
    const text = screen.getByRole("textbox", { name: "Texte" })
    await user.clear(text)
    await user.type(text, "#eeeeee")
    expect(screen.getByText(/1,2:1 sur Fond/).textContent).toContain("4,5:1")
    expect(screen.getByRole("status", { name: "Contrastes" }).textContent).toMatch(
      /\d+ contrastes? insuffisants?/,
    )
  })

  it("counts one contrast alone, then none", async () => {
    const passing = (values: Record<string, string>) => ({
      version: 1,
      values: {
        light: { input: "#767676", ring: "#767676", "muted-foreground": "#595959", ...values },
        dark: { input: "#8a8a8a", ring: "#8a8a8a", "muted-foreground": "#bbbbbb" },
      },
      locale: "en",
      messages: {},
    })
    localStorage.setItem(STORAGE_KEY, JSON.stringify(passing({ foreground: "#eeeeee" })))
    const user = await fine()
    const status = screen.getByRole("status", { name: "Contrastes" })
    expect(status.textContent).toContain("1 contraste insuffisant")
    await user.click(screen.getByRole("button", { name: "Remettre : Texte" }))
    expect(status.textContent).toBe("Tous les contrastes vérifiés passent.")
  })

  it("offers a font typed by hand in the list, and can leave the page's again", async () => {
    const user = await fine()
    await user.click(screen.getByText("Police et arrondis"))
    await screen.findByRole("textbox", { name: "Police" })
    await user.type(screen.getByRole("textbox", { name: "Police" }), "Verdana")
    const list = screen.getByRole<HTMLSelectElement>("combobox", { name: "Police : liste" })
    expect(list.value).toBe("Verdana")
    await user.selectOptions(list, "Celle de la page")
    expect(stored().values.light).toEqual({})
  })

  it("puts everything back", async () => {
    const user = await fine()
    await user.click(screen.getByRole("radio", { name: "Sombre" }))
    const primary = screen.getByRole("textbox", { name: "Couleur principale" })
    await user.clear(primary)
    await user.type(primary, "red")
    await user.click(screen.getByRole("button", { name: "Menu" }))
    await user.click(await screen.findByRole("menuitem", { name: "Tout réinitialiser" }))
    expect(stored().values).toEqual({ light: {}, dark: {} })
  })
})

describe("the language", () => {
  const open = async () => {
    const user = await show()
    await openPanel(user, "Langue")
    return user
  }

  it("writes the props of the locale and of the changed texts", async () => {
    const user = await open()
    await user.selectOptions(screen.getByRole("combobox", { name: "Langue des vues" }), "fr")
    await user.type(screen.getByRole("searchbox", { name: "Chercher un texte" }), "layout.board")
    await user.type(screen.getByRole("textbox", { name: "layout.board" }), "Colonnes")
    const props = await withCode(user, async (result) => {
      await user.click(within(result).getByRole("tab", { name: "Props" }))
      return result.querySelector("pre")?.textContent
    })
    expect(props).toContain('locale="fr"')
    expect(props).toContain('"layout.board": "Colonnes"')
    expect(screen.getByText("1 texte modifié") === null).toBe(false)
    await user.clear(screen.getByRole("searchbox", { name: "Chercher un texte" }))
    await user.type(screen.getByRole("textbox", { name: "layout.table" }), "Grille")
    expect(screen.getByText("2 textes modifiés") === null).toBe(false)
  })

  it("takes another language by its code", async () => {
    const user = await open()
    await user.selectOptions(screen.getByRole("combobox", { name: "Langue des vues" }), "autre")
    const code = screen.getByRole("textbox", { name: "Code de la langue" })
    await user.type(code, "de")
    expect(stored().locale).toBe("de")
    await user.clear(code)
    await user.type(code, "1")
    expect(screen.getByText(/pas un code de langue/) === null).toBe(false)
  })

  it("opens on the language it was left in", async () => {
    localStorage.setItem(STORAGE_KEY, '{"version":1,"locale":"de"}')
    await open()
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Code de la langue" }).value).toBe(
      "de",
    )
  })

  it("narrows the list, and says when there is more than it shows", async () => {
    const user = await open()
    expect(screen.getByText(/premiers sur/) === null).toBe(false)
    await user.selectOptions(screen.getByRole("combobox", { name: "Famille de textes" }), "agg")
    expect(screen.getAllByRole("textbox")).toHaveLength(5)
    await user.click(screen.getByRole("checkbox", { name: "Modifiés seulement" }))
    expect(screen.getByText("Aucun texte ne correspond.") === null).toBe(false)
  })
})

describe("the preview", () => {
  it("is sent the settings once ready, and again at each change", async () => {
    const user = await show()
    const frame = screen.getByTitle<HTMLIFrameElement>("Aperçu")
    const target = frame.contentWindow as Window
    const sent = vi.spyOn(target, "postMessage").mockImplementation(() => {})
    const say = (data: unknown, source: unknown) =>
      act(() => {
        const event = new MessageEvent("message", { data })
        Object.defineProperty(event, "source", { value: source })
        window.dispatchEvent(event)
      })
    say(readyMessage(), {})
    say({ source: "x" }, target)
    expect(sent).not.toHaveBeenCalled()
    say(readyMessage(), target)
    expect(sent.mock.lastCall?.[0]).toMatchObject({ view: "table", mode: "light" })
    await user.click(screen.getByRole("radio", { name: "Board" }))
    await user.click(screen.getByRole("radio", { name: "Sombre" }))
    expect(sent.mock.lastCall?.[0]).toMatchObject({ view: "board", mode: "dark" })
  })

  it("has widths to try, and a way to open it alone on the same view", async () => {
    const user = await show()
    const frame = screen.getByTitle<HTMLIFrameElement>("Aperçu")
    expect(frame.style.width).toBe("100%")
    await user.click(screen.getByRole("radio", { name: "Mobile" }))
    expect(frame.style.width).toBe("390px")
    await user.click(screen.getByRole("radio", { name: "Roadmap" }))
    expect(screen.getByRole("link", { name: "Ouvrir l'aperçu seul" }).getAttribute("href")).toBe(
      "about:blank?view=roadmap",
    )
  })
})

describe("the preview frame", () => {
  const small = () =>
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  const frame = () => screen.getByTitle("Aperçu")
  const open = async () => {
    await act(async () => void render(<Builder previewSrc="about:blank" />))
    return userEvent.setup()
  }

  it("is loaded at once beside the selectors", async () => {
    await open()
    expect(frame().getAttribute("src")).toBe("about:blank")
    expect(screen.queryByRole("button", { name: "Afficher l'aperçu" }) === null).toBe(true)
  })

  it("waits on a small screen for a first gesture: a whole viewer is heavy", async () => {
    small()
    const user = await open()
    expect(frame().getAttribute("src")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Afficher l'aperçu" }))
    expect(frame().getAttribute("src")).toBe("about:blank")
    expect(screen.queryByRole("button", { name: "Afficher l'aperçu" }) === null).toBe(true)
    vi.unstubAllGlobals()
  })

  it("is loaded by a click alone, as a screen reader sends it", async () => {
    small()
    await open()
    fireEvent.click(screen.getByRole("button", { name: "Afficher l'aperçu" }))
    expect(frame().getAttribute("src")).toBe("about:blank")
    vi.unstubAllGlobals()
  })

  it("is loaded by a key pressed anywhere too", async () => {
    small()
    const user = await open()
    await user.keyboard("{Tab}")
    expect(frame().getAttribute("src")).toBe("about:blank")
    vi.unstubAllGlobals()
  })
})
