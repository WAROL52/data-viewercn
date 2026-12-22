import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { restore } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Builder } from "./builder"

beforeEach(() => localStorage.clear())

const stored = () => restore(localStorage.getItem(STORAGE_KEY))
const result = () => screen.getByRole("region", { name: "Résultat" })
const guide = () => within(result()).getByRole("tabpanel")
const show = async () => {
  const user = userEvent.setup()
  await act(async () => void render(<Builder previewSrc="about:blank" />))
  await user.click(screen.getByRole("tab", { name: "Projet" }))
  return user
}
const openGuide = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("tab", { name: "Guide" }))

describe("the questions", () => {
  it("writes the guide of the answers", async () => {
    const user = await show()
    await openGuide(user)
    expect(guide().textContent).toContain(
      "pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn",
    )
    await user.click(screen.getByRole("radio", { name: "Vite" }))
    await user.click(screen.getByRole("radio", { name: "npm" }))
    await user.click(screen.getByRole("radio", { name: "Sans src/" }))
    await user.click(screen.getByRole("radio", { name: "Déjà sur UI SDK" }))
    for (const layout of ["Board", "Roadmap", "Graphiques", "Dashboard"])
      await user.click(screen.getByRole("checkbox", { name: layout }))
    for (const extra of ["Panneau de répartition", "Boutons d'en-tête", "Vues enregistrées"])
      await user.click(screen.getByRole("checkbox", { name: extra }))
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Bibliothèque de traduction" }),
      "i18next",
    )
    expect(stored().project).toMatchObject({
      framework: "vite",
      manager: "npm",
      srcDir: false,
      shadcn: "ui-sdk",
      layouts: ["table"],
      slice: true,
      actions: true,
      savedViews: true,
      i18n: "i18next",
    })
    expect(guide().textContent).toContain(
      "npx shadcn@latest add WAROL52/data-viewercn/data-viewercn-table",
    )
    expect(guide().textContent).not.toContain("init -b ui-sdk")
  })

  it("keeps at least one layout, and takes one back", async () => {
    const user = await show()
    await user.click(screen.getByRole("checkbox", { name: "Table" }))
    await user.click(screen.getByRole("checkbox", { name: "Table" }))
    expect(stored().project.layouts).toHaveLength(5)
    for (const layout of ["Table", "Board", "Roadmap", "Graphiques", "Dashboard"])
      await user.click(screen.getByRole("checkbox", { name: layout }))
    expect(stored().project.layouts).toEqual(["dashboard"])
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Dashboard" }).disabled).toBe(
      true,
    )
  })

  it("asks for Prisma, and copies a whole step at once", async () => {
    const user = await show()
    await user.click(screen.getByRole("radio", { name: "Avec Prisma" }))
    await openGuide(user)
    await user.click(
      screen.getByRole("button", { name: "Tout copier : Exposer la source et les routes" }),
    )
    expect(await navigator.clipboard.readText()).toContain("`src/lib/source.ts`")
  })

  it("copies the whole guide", async () => {
    const user = await show()
    await openGuide(user)
    await user.click(screen.getByRole("button", { name: "Copier tout le guide" }))
    const text = await navigator.clipboard.readText()
    expect(text).toContain("## Installer data-viewercn")
    expect(text).toContain("## Vérifier")
  })

  it("sets how the project turns dark from the result too", async () => {
    const user = await show()
    await user.click(within(result()).getByRole("radio", { name: "Préférence du système" }))
    expect(stored().project.dark).toBe("media")
  })
})

describe("the application's theme", () => {
  const paste = async (user: ReturnType<typeof userEvent.setup>, css: string) => {
    const area = screen.getByRole("textbox", { name: "Votre feuille de style" })
    await user.clear(area)
    await user.click(area)
    await user.paste(css)
  }

  it("becomes the start, and says what it read and what it couldn't", async () => {
    const user = await show()
    await paste(user, ":root { --primary: red; --ring: tomato; --x: url(a) } .card { color: red }")
    const summary = screen.getByRole("status", { name: "Ce qui a été lu" })
    expect(summary.textContent).toContain("2 variables")
    expect(summary.textContent).toContain(".card")
    expect(summary.textContent).toContain("--x")
    expect(summary.textContent).toContain("--ring : tomato")
    await user.click(screen.getByRole("tab", { name: "Thème" }))
    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: "Couleur principale" }).value,
    ).toBe("red")
    expect(within(result()).getByText(/Rien à ajouter/) === null).toBe(false)
  })

  it("counts one variable as one, and says nothing more when all is read", async () => {
    const user = await show()
    await paste(user, ".dark { --primary: black }")
    expect(screen.getByRole("status", { name: "Ce qui a été lu" }).textContent).toBe(
      "1 variable lue.",
    )
  })

  it("can be taken away again", async () => {
    const user = await show()
    await paste(user, ":root { --primary: red }")
    await user.click(screen.getByRole("button", { name: "Retirer ce thème" }))
    expect(stored().theme).toBe("")
    expect(screen.queryByRole("status", { name: "Ce qui a été lu" }) === null).toBe(true)
  })
})
