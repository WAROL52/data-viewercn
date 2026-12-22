import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { viewMessage } from "../builder/protocol"
import { restore } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"
import { Builder } from "./builder"

beforeEach(() => localStorage.clear())

const stored = () => restore(localStorage.getItem(STORAGE_KEY))
const keys = () => Object.keys(stored().data?.fields ?? {})
const show = async () => {
  const user = userEvent.setup()
  await act(async () => void render(<Builder previewSrc="about:blank" />))
  await user.click(screen.getByRole("button", { name: /^Champs et données/ }))
  return user
}
const panel = () => within(screen.getByRole("region", { name: "Réglages" }))
const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(panel().getByRole("button", { name }))
/** As the preview does, from its frame. */
const previewShows = async (query: string) => {
  const frame = screen.getByTitle<HTMLIFrameElement>("Aperçu")
  await act(async () => {
    const event = new MessageEvent("message", { data: viewMessage(query), origin: location.origin })
    Object.defineProperty(event, "source", { value: frame.contentWindow })
    window.dispatchEvent(event)
  })
}

describe("the fields", () => {
  it("start as the example's, then are described one by one", async () => {
    const user = await show()
    await press(user, "Décrire mes champs")
    expect(keys()).toEqual(["title", "status", "estimate", "due", "urgent"])
    await press(user, "Ajouter un champ")
    const name = panel().getByRole("textbox", { name: "Nom du champ field" })
    await user.clear(name)
    await user.type(name, "owner{Enter}")
    await user.type(panel().getByRole("textbox", { name: "Libellé de owner" }), "Owner")
    await user.selectOptions(panel().getByRole("combobox", { name: "Type de owner" }), "select")
    await user.click(panel().getByRole("checkbox", { name: "owner modifiable" }))
    await press(user, "Monter owner")
    expect(keys()).toEqual(["title", "status", "estimate", "due", "owner", "urgent"])
    await press(user, "Descendre owner")
    await press(user, "Retirer le champ urgent")
    expect(stored().data?.fields.owner).toEqual({
      type: "select",
      label: "Owner",
      editable: false,
      options: [{ value: "A" }, { value: "B" }],
    })
    expect(keys()).toEqual(["title", "status", "estimate", "due", "owner"])
    await press(user, "Revenir aux champs d'exemple")
    expect(stored().data).toBeNull()
  })

  it("keeps a name that can't be taken as it was", async () => {
    const user = await show()
    await press(user, "Décrire mes champs")
    const name = panel().getByRole<HTMLInputElement>("textbox", { name: "Nom du champ status" })
    await user.clear(name)
    await user.type(name, "title")
    await user.tab()
    expect(name.value).toBe("status")
    expect(keys()).toContain("status")
  })

  it("have choices with their colors", async () => {
    const user = await show()
    await press(user, "Décrire mes champs")
    await press(user, "Ajouter un choix à status")
    const added = panel().getByRole("textbox", { name: "Choix 3 de status" })
    await user.clear(added)
    await user.type(added, "Later")
    await user.type(
      panel().getByRole("textbox", { name: "Libellé du choix 3 de status" }),
      "Plus tard",
    )
    fireEvent.change(panel().getByLabelText("Couleur du choix 3 de status"), {
      target: { value: "#112233" },
    })
    expect(stored().data?.fields.status?.options?.[2]).toEqual({
      value: "Later",
      label: "Plus tard",
      color: "#112233",
    })
    await press(user, "Retirer la couleur du choix 1 de status")
    await press(user, "Retirer le choix 2 de status")
    expect(stored().data?.fields.status?.options?.map((o) => [o.value, o.color])).toEqual([
      ["Todo", undefined],
      ["Later", "#112233"],
    ])
  })

  it("are read from a sample, which stays here", async () => {
    const user = await show()
    const area = panel().getByRole("textbox", { name: "Exemple en JSON" })
    await user.click(area)
    await user.paste("not json")
    await press(user, "Déduire les champs")
    expect(panel().getByRole("alert").textContent).toContain("liste d'objets")
    await user.clear(area)
    await user.paste('[{"name":"Acme","amount":12}]')
    await press(user, "Déduire les champs")
    expect(keys()).toEqual(["name", "amount"])
    expect(panel().queryByRole("alert") === null).toBe(true)
    expect(panel().getByText(/1 ligne d'exemple/) === null).toBe(false)
    await user.clear(area)
    await user.paste('[{"name":"A"},{"name":"B"}]')
    await press(user, "Déduire les champs")
    expect(panel().getByText(/2 lignes d'exemple/) === null).toBe(false)
  })

  it("survives a browser that has no room left", async () => {
    const user = await show()
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full")
    })
    await press(user, "Décrire mes champs")
    expect(panel().getByRole("textbox", { name: "Nom du champ title" }) === null).toBe(false)
    vi.restoreAllMocks()
  })
})

describe("the start view", () => {
  it("is taken from what the preview shows, and can be dropped", async () => {
    const user = await show()
    const take = () =>
      panel().getByRole<HTMLButtonElement>("button", { name: "Partir de cette vue" })
    expect(take().disabled).toBe(true)
    await previewShows("layout=board&columns=status")
    await user.click(take())
    expect(stored().start).toBe("layout=board&columns=status")
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Board" }).checked).toBe(true)
    expect(panel().getByText("?layout=board&columns=status") === null).toBe(false)
    await press(user, "Revenir à la vue par défaut")
    expect(stored().start).toBe("")
  })

  it("says what of it the fields don't have", async () => {
    const user = await show()
    await previewShows("group=priority")
    await press(user, "Partir de cette vue")
    expect(panel().getByRole("status", { name: "Vue de départ" }).textContent).toContain("group")
  })
})
