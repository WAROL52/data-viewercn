import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { useState } from "react"
import { beforeAll, expect, test } from "vitest"
import { type BlockKind, type DashboardDef, defaultDashboard, SLOTS } from "../model/dashboard.ts"
import { field } from "../model/fields.ts"
import { chartReady } from "../test/chart-ready.tsx"
import { DashboardView } from "./dashboard.tsx"
import { Harness } from "./harness.tsx"
import { useStoredDashboard } from "./use-stored-dashboard.ts"

beforeAll(chartReady, 90_000)

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
  points: field.number({ label: "Points" }),
}
const items = [
  { id: 1, title: "Login", status: "todo", points: 3 },
  { id: 2, title: "Cart", status: "done", points: 5 },
]

let latest: DashboardDef = defaultDashboard()

function Stateful({ initial }: { initial?: DashboardDef }) {
  const [value, setValue] = useState(initial ?? defaultDashboard())
  latest = value
  return (
    <Harness fields={fields} items={items}>
      <DashboardView value={value} onValueChange={setValue} />
    </Harness>
  )
}

/** The page as text: each section's layout, then what each place holds. */
const page = () =>
  latest.sections.map((s) => {
    const held = SLOTS[s.layout].map(
      (_, i) => latest.blocks.find((b) => b.section === s.id && b.slot === i)?.id ?? "-",
    )
    return `${s.layout}: ${held.join(" ")}`
  })

async function editing(initial?: DashboardDef) {
  const user = userEvent.setup()
  const view = render(<Stateful {...(initial ? { initial } : {})} />)
  await user.click(screen.getByRole("button", { name: "Edit dashboard" }))
  const pick = async (trigger: string, item: string) => {
    await user.click(screen.getByRole("button", { name: trigger }))
    await user.click(await screen.findByRole("menuitem", { name: item }))
  }
  return { user, pick, view }
}

test("each kind of block shows the items its own way", () => {
  const block = (id: string, kind: BlockKind, view = "") => ({
    id,
    kind,
    title: id,
    section: id,
    slot: 0,
    view,
  })
  const blocks = [
    block("Grid", "table"),
    block("Cards", "board"),
    block("Plan", "roadmap"),
    block("Bars", "chart"),
    block("Points", "stat", "q=status:todo&agg=sum:points"),
    block("Nothing", "table", "q=status:nope"),
    { ...block("Notes", "text"), text: "Hello" },
  ]
  render(
    <Stateful
      initial={{
        sections: blocks.map((b) => ({ id: b.id, layout: "full", height: "m" })),
        blocks,
      }}
    />,
  )
  for (const slot of ["table", "board", "roadmap", "chart"])
    expect(document.querySelectorAll(`[data-slot="${slot}"]`).length).toBeGreaterThan(0)
  expect(screen.getByText("Sum, Points")).toBeTruthy()
  expect(screen.getByText("Hello")).toBeTruthy()
  expect(screen.getByText("No item matches this view.")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Configure Cards" })).toBeTruthy()
})

test("a block's view is configured in its menu, and kept with the block", async () => {
  const { user, pick } = await editing()
  const view = (id: string) => latest.blocks.find((b) => b.id === id)?.view
  await user.click(screen.getByRole("button", { name: "Configure Latest items" }))
  expect(screen.queryByRole("menuitemradio", { name: "Board" })).toBeNull()
  await user.click(await screen.findByRole("menuitem", { name: /Group by/ }))
  await user.click(await screen.findByRole("menuitemradio", { name: /status/i }))
  expect(view("s3")).toBe("group=status")
  await user.keyboard("{Escape}{Escape}")
  const row = async (name: RegExp) => {
    await user.click(screen.getByRole("button", { name: "Configure Items" }))
    await user.click(await screen.findByRole("menuitem", { name }))
  }
  await row(/Calculation/)
  await user.click(await screen.findByRole("menuitemradio", { name: "Average" }))
  expect(view("s1")).toBe("agg=avg%3Apoints")
  await user.keyboard("{Escape}{Escape}")
  await row(/Field/)
  await user.click(await screen.findByRole("menuitemradio", { name: "Points" }))
  await user.keyboard("{Escape}{Escape}")
  await row(/Calculation/)
  await user.click(await screen.findByRole("menuitemradio", { name: "Count" }))
  expect(view("s1")).toBe("")
})

test("a block is filtered on its own, and closing the field takes the filter away", async () => {
  const user = userEvent.setup()
  render(<Stateful />)
  const toggle = screen.getByRole("button", { name: "Filter Items" })
  await user.click(toggle)
  await user.type(screen.getByRole("combobox"), "status:done{Enter}")
  expect(latest.blocks[0]?.view).toBe("q=status%3Adone")
  await user.click(toggle)
  expect(latest.blocks[0]?.view).toBe("")
  await user.click(toggle)
  await user.click(toggle)
  expect(screen.queryByRole("combobox")).toBeNull()
})

test("a block is renamed while editing", async () => {
  const { user } = await editing()
  await user.type(screen.getByRole("textbox", { name: "Title of Items" }), "!")
  expect(latest.blocks[0]?.title).toBe("Items!")
})

test("sections are added where asked, with the layout chosen", async () => {
  const { pick } = await editing()
  await pick("Add a section at position 2", "Three thirds")
  expect(page()).toEqual(["wide-end: s1 s2", "thirds: - - -", "wide-start: s3 s4"])
  await pick("Add a section at position 1", "Four quarters")
  expect(page()[0]).toBe("quarters: - - - -")
})

test("a section's layout, height and place change from its bar", async () => {
  const { pick } = await editing()
  await pick("Layout of section 1", "One")
  expect(page()).toEqual(["full: s1", "full: s2", "wide-start: s3 s4"])
  await pick("Actions for Section 1", "Large height")
  expect(latest.sections[0]?.height).toBe("l")
  await pick("Actions for Section 1", "Move down")
  expect(page()[1]).toBe("full: s1")
  await pick("Actions for Section 2", "Move up")
  expect(page()[0]).toBe("full: s1")
  await pick("Actions for Section 1", "Duplicate")
  expect(page().slice(0, 2)).toEqual(["full: s1", "full: s5"])
})

test("an empty section goes at once, one with blocks asks first", async () => {
  const { user, pick } = await editing()
  await pick("Add a section at position 3", "One")
  await pick("Actions for Section 3", "Delete")
  expect(latest.sections).toHaveLength(2)
  await pick("Actions for Section 1", "Delete")
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
  expect(latest.sections).toHaveLength(2)
  await pick("Actions for Section 1", "Delete")
  const again = await screen.findByRole("alertdialog")
  await user.click(within(again).getByRole("button", { name: "Delete" }))
  expect(page()).toEqual(["wide-start: s3 s4"])
})

test("what removes warns whoever reads the menu", async () => {
  const { user, pick } = await editing()
  // A block of text, to have one whose name is known.
  await pick("Layout of section 1", "Three thirds")
  await pick("Add to Section 1, place 3", "Text")
  for (const trigger of ["Actions for Section 1", "Actions for Note"]) {
    await user.click(screen.getByRole("button", { name: trigger }))
    const item = await screen.findByRole("menuitem", { name: "Delete" })
    expect(item.getAttribute("data-agent-confirm")).toBe("It is removed from this dashboard.")
    await user.keyboard("{Escape}")
  }
})

test("a block is added to an empty place, copied and removed", async () => {
  const { user, pick } = await editing()
  await pick("Layout of section 1", "Three thirds")
  await pick("Add to Section 1, place 3", "Text")
  expect(page()[0]).toBe("thirds: s1 s2 s5")
  await pick("Actions for Note", "Duplicate")
  expect(page()[1]).toBe("full: s6")
  await pick("Actions for Note (copy)", "Delete")
  const dialog = await screen.findByRole("alertdialog")
  await user.click(within(dialog).getByRole("button", { name: "Delete" }))
  expect(latest.blocks.map((b) => b.id)).not.toContain("s6")
})

test("outside editing nothing is offered, and empty sections don't show", async () => {
  const { user, pick, view } = await editing()
  await pick("Add a section at position 3", "Two halves")
  await user.click(screen.getByRole("button", { name: "Done" }))
  expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull()
  expect(view.container.querySelectorAll('[data-slot="dashboard-section"]')).toHaveLength(2)
})

test("an empty dashboard says so, until it is edited", async () => {
  const { user } = await editing({ sections: [], blocks: [] })
  expect(screen.queryByText("This dashboard is empty.")).toBeNull()
  expect(screen.getByRole("button", { name: "Add a section at position 1" })).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Done" }))
  expect(screen.getByText("This dashboard is empty.")).toBeTruthy()
})

test("an agent swaps two blocks and moves a section while editing", async () => {
  await editing()
  const agent = createAgent()
  // One step at a time: the page is redrawn between two of them.
  for (const step of [
    { ref: "Dashboard", action: "move", args: ["s1", "r2:0"] },
    { ref: "Dashboard", action: "moveSection", args: ["r2", 0] },
  ])
    await act(async () => {
      const result = await agent.act({ steps: [step] })
      expect(result.ok, result.error?.message).toBe(true)
    })
  expect(page()).toEqual(["wide-start: s1 s4", "wide-end: s3 s2"])
})

test("a section is carried by its handle with the keyboard", async () => {
  const { user } = await editing()
  screen.getByRole("button", { name: "Section 1" }).focus()
  await user.keyboard(" {ArrowDown} ")
  expect(latest.sections.map((s) => s.id)).toEqual(["r2", "r1"])
})

test("a block knows who @me is, and passes on what the dashboard was given", async () => {
  const user = userEvent.setup()
  render(
    <Harness
      fields={{ ...fields, owner: field.text() }}
      items={[
        { id: 1, title: "a", owner: "ana" },
        { id: 2, title: "b", owner: "bo" },
      ]}
      me="ana"
      calendar={[]}
      onCalendarChange={() => {}}
      itemActions={() => null}
      onItemChange={() => {}}
    >
      <DashboardView
        value={{
          sections: [{ id: "r", layout: "full", height: "m" }],
          blocks: [
            { id: "s", kind: "table", title: "Mine", section: "r", slot: 0, view: "q=owner:@me" },
          ],
        }}
        onValueChange={() => {}}
      />
    </Harness>,
  )
  expect(screen.getByText("a")).toBeTruthy()
  expect(screen.queryByText("b")).toBeNull()
  await user.click(screen.getByRole("button", { name: "Filter Mine" }))
})

test("the dashboard is kept in the browser's storage", async () => {
  localStorage.clear()
  function Stored() {
    const [value, setValue] = useStoredDashboard("test:dashboard")
    return (
      <Harness fields={fields} items={items}>
        <DashboardView value={value} onValueChange={setValue} />
      </Harness>
    )
  }
  const user = userEvent.setup()
  const first = render(<Stored />)
  await user.click(screen.getByRole("button", { name: "Edit dashboard" }))
  await user.type(screen.getByRole("textbox", { name: "Title of Items" }), "!")
  first.unmount()
  render(<Stored />)
  expect(screen.getByRole("heading", { name: "Items!" })).toBeTruthy()
  localStorage.clear()
})

test("a stat counts on the number field chosen, and only counts without one", async () => {
  const user = userEvent.setup()
  const block = { id: "s", kind: "stat" as const, title: "N", section: "r", slot: 0 }
  const initial: DashboardDef = {
    sections: [{ id: "r", layout: "full", height: "m" }],
    blocks: [{ ...block, view: "agg=sum:points" }],
  }
  const seen: string[] = []
  const { unmount } = render(
    <Harness fields={{ ...fields, cost: field.number({ label: "Cost" }) }} items={items}>
      <DashboardView value={initial} onValueChange={(d) => seen.push(d.blocks[0]?.view ?? "")} />
    </Harness>,
  )
  const open = async (name: RegExp) => {
    await user.click(screen.getByRole("button", { name: "Configure N" }))
    await user.click(await screen.findByRole("menuitem", { name }))
  }
  await open(/Field/)
  await user.click(await screen.findByRole("menuitemradio", { name: "Cost" }))
  expect(seen).toEqual(["agg=sum%3Acost"])
  unmount()
  render(
    <Harness fields={{ title: fields.title }} items={items}>
      <DashboardView
        value={{ ...initial, blocks: [{ ...block, view: "" }] }}
        onValueChange={() => {}}
      />
    </Harness>,
  )
  await open(/Calculation/)
  expect(await screen.findAllByRole("menuitemradio")).toHaveLength(1)
})

test("how a block is being read is not saved with it", async () => {
  const user = userEvent.setup()
  const seen: DashboardDef[] = []
  render(
    <Harness fields={fields} items={items}>
      <DashboardView
        value={{
          sections: [{ id: "r", layout: "full", height: "m" }],
          blocks: [
            { id: "s", kind: "table", title: "G", section: "r", slot: 0, view: "group=status" },
          ],
        }}
        onValueChange={(d) => seen.push(d)}
      />
    </Harness>,
  )
  const toggle = document.querySelector('[data-slot="table"] [aria-expanded="true"]') as HTMLElement
  await user.click(toggle)
  expect(document.querySelectorAll('[aria-expanded="false"]').length).toBeGreaterThan(0)
  expect(screen.queryByText("Login") === null || screen.queryByText("Cart") === null).toBe(true)
  expect(seen).toHaveLength(0)
  // Nor is the item opened from it.
  await user.click(toggle)
  await user.click(screen.getByRole("button", { name: "Login" }))
  expect(await screen.findByRole("dialog")).toBeTruthy()
  expect(seen).toHaveLength(0)
})
