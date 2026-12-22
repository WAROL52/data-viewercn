import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { INITIAL, restore, serialize, setProject, setValue } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Builder } from "./builder"

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

const stored = () => restore(localStorage.getItem(STORAGE_KEY))
const show = async () => {
  const user = userEvent.setup()
  await act(async () => void render(<Builder previewSrc="about:blank" />))
  return user
}
const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name} :`) })
type User = ReturnType<typeof userEvent.setup>
const pick = async (user: User, name: string, option: string) => {
  await user.click(row(name))
  await user.click(await screen.findByRole("menuitemradio", { name: option }))
}

describe("the selectors", () => {
  it("offer shadcn's eight styles, with the one in use checked", async () => {
    const user = await show()
    await user.click(row("Style"))
    const items = await screen.findAllByRole("menuitemradio")
    expect(items.map((i) => i.textContent)).toEqual([
      "Vega",
      "Nova",
      "Maia",
      "Lyra",
      "Mira",
      "Luma",
      "Sera",
      "Rhea",
    ])
    expect(screen.getByRole("menuitemradio", { name: "Nova" }).getAttribute("aria-checked")).toBe(
      "true",
    )
  })

  it("apply what is picked, and say it on their row", async () => {
    const user = await show()
    await pick(user, "Style", "Lyra")
    await pick(user, "Couleur de base", "Stone")
    await pick(user, "Thème", "Red")
    await pick(user, "Graphiques", "Blue")
    await pick(user, "Titres", "Lora")
    await pick(user, "Police", "Inter")
    await pick(user, "Arrondis", "Grands")
    expect(stored().choices).toEqual({
      style: "lyra",
      baseColor: "stone",
      accent: "red",
      chart: "blue",
      heading: "lora",
      font: "inter",
      radius: "large",
    })
    expect(row("Thème").textContent).toContain("Red")
  })

  it("names what a selector does while nothing is picked", async () => {
    await show()
    expect(row("Thème").textContent).toContain("Neutral")
    expect(row("Graphiques").textContent).toContain("data-viewercn")
    expect(row("Police").textContent).toContain("Auto")
  })

  it("draws a look at random", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99)
    const user = await show()
    await user.click(screen.getByRole("button", { name: "Mélanger" }))
    expect(stored().choices.style).toBe("rhea")
    vi.mocked(Math.random).mockRestore()
  })
})

describe("the preset code", () => {
  it("follows the configuration, and is copied with its flag", async () => {
    const user = await show()
    const copy = () => screen.getByRole("button", { name: /^Copier le code de preset/ })
    await waitFor(() => expect(copy().textContent).toContain("--preset d0"))
    await pick(user, "Style", "Vega")
    await waitFor(() => expect(copy().textContent).toContain("--preset d1"))
    await user.click(copy())
    expect(await navigator.clipboard.readText()).toBe("--preset d1")
    expect(screen.getByRole("status").textContent).toContain("Code copié")
  })

  it("says when it can't be copied", async () => {
    const user = await show()
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("no"))
    await user.click(screen.getByRole("button", { name: /^Copier le code de preset/ }))
    expect(screen.getByRole("status").textContent).toContain("Copie impossible")
  })

  it("opens a code that is pasted, and says what is wrong with one", async () => {
    const user = await show()
    await user.click(screen.getByRole("button", { name: "Ouvrir un preset" }))
    const field = await screen.findByRole("textbox", { name: "Code de preset" })
    await user.type(field, "z1{Enter}")
    expect(screen.getByRole("alert").textContent).toContain("version plus récente")
    await user.clear(field)
    await user.type(field, "??{Enter}")
    expect(screen.getByRole("alert").textContent).toContain("illisible")
    await user.clear(field)
    await user.type(field, "d1{Enter}")
    await waitFor(() => expect(stored().choices.style).toBe("vega"))
    expect(screen.queryByRole("textbox", { name: "Code de preset" }) === null).toBe(true)
  })
})

describe("the panels", () => {
  it("take the place of the selectors, and give it back", async () => {
    const user = await show()
    for (const name of ["Réglages fins", "Langue", "Champs et données", "Projet"]) {
      await user.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }))
      expect(document.activeElement === screen.getByRole("heading", { name })).toBe(true)
      expect(screen.queryByRole("button", { name: /^Style :/ }) === null).toBe(true)
      await user.click(screen.getByRole("button", { name: "Retour aux sélecteurs" }))
      // The reader of a keyboard is put back where they left.
      expect(document.activeElement?.textContent?.startsWith(name)).toBe(true)
    }
  })

  it("keeps the result and the guide behind Get Code", async () => {
    const user = await show()
    expect(screen.queryByRole("region", { name: "Résultat" }) === null).toBe(true)
    await pick(user, "Thème", "Red")
    await user.click(screen.getByRole("button", { name: "Get Code" }))
    const result = await screen.findByRole("region", { name: "Résultat" })
    expect(result.querySelector("pre")?.textContent).toContain("--primary:")
    await user.click(within(result).getByRole("tab", { name: "Guide" }))
    expect(within(result).getByRole("button", { name: "Copier tout le guide" }) === null).toBe(
      false,
    )
  })
})

describe("what a row says", () => {
  it("counts what was set by hand, and names the framework", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      serialize(setProject(setValue(INITIAL, "radius", "light", "1rem"), { framework: "vite" })),
    )
    await show()
    expect(screen.getByRole("button", { name: /^Réglages fins/ }).textContent).toContain(
      "1 à la main",
    )
    expect(screen.getByRole("button", { name: /^Projet/ }).textContent).toContain("Vite")
  })
})

describe("a small screen", () => {
  const narrow = () => {
    const listeners: (() => void)[] = []
    const media = {
      matches: true,
      addEventListener: (_: string, listener: () => void) => listeners.push(listener),
      removeEventListener: () => {},
    }
    vi.stubGlobal("matchMedia", () => media)
    return (matches: boolean) =>
      act(async () => {
        media.matches = matches
        for (const listener of listeners) listener()
      })
  }

  it("keeps the selectors in a drawer", async () => {
    const resize = narrow()
    const user = await show()
    expect(screen.queryByRole("button", { name: /^Style :/ }) === null).toBe(true)
    await user.click(screen.getByRole("button", { name: "Réglages" }))
    expect(row("Style") === null).toBe(false)
    await resize(false)
    expect(screen.queryByRole("button", { name: "Réglages" }) === null).toBe(true)
    expect(row("Style") === null).toBe(false)
  })
})
