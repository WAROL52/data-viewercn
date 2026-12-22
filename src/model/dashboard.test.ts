import { expect, test } from "vitest"
import {
  addBlock,
  addSection,
  BLOCK_KINDS,
  blockAt,
  blockState,
  type DashboardDef,
  defaultDashboard,
  duplicateBlock,
  duplicateSection,
  moveBlock,
  newBlock,
  normalize,
  orderSections,
  parseDashboard,
  removeBlock,
  removeSection,
  SECTION_LAYOUTS,
  SLOTS,
  setSectionHeight,
  setSectionLayout,
  slotKey,
  slotLists,
  slotOf,
  updateBlock,
} from "./dashboard"
import { field } from "./fields"
import { createTranslator } from "./i18n"

/** The page as text: each section's layout, then what each place holds. */
const page = (def: DashboardDef): string[] =>
  def.sections.map(
    (s) =>
      `${s.layout}: ${SLOTS[s.layout].map((_, i) => blockAt(def, s.id, i)?.id ?? "-").join(" ")}`,
  )

test("every layout fills a grid of six columns by six rows, without overlap", () => {
  for (const layout of SECTION_LAYOUTS) {
    const cells = SLOTS[layout].flatMap(({ col, cols, row, rows }) =>
      Array.from(
        { length: cols * rows },
        (_, i) => `${col + (i % cols)}/${row + Math.floor(i / cols)}`,
      ),
    )
    expect([layout, cells.length, new Set(cells).size]).toEqual([layout, 36, 36])
  }
})

test("the default dashboard is a page of sections, already normal", () => {
  const def = defaultDashboard()
  expect(page(def)).toEqual(["wide-end: s1 s2", "wide-start: s3 s4"])
  expect(normalize(def)).toEqual(def)
})

test("sections are added where asked, at the end otherwise", () => {
  const def = addSection(addSection(defaultDashboard(), "full"), "thirds", 0)
  expect(page(def)).toEqual(["thirds: - - -", "wide-end: s1 s2", "wide-start: s3 s4", "full: -"])
  expect(def.sections.map((s) => s.id)).toEqual(["r4", "r1", "r2", "r3"])
  expect(def.sections[0]?.height).toBe("m")
})

test("sections change order and height, and go with what they hold", () => {
  const def = defaultDashboard()
  expect(page(orderSections(def, ["r2", "r1", "gone"]))).toEqual([
    "wide-start: s3 s4",
    "wide-end: s1 s2",
  ])
  // One left out of the order stays, after the others.
  expect(orderSections(def, ["r2"]).sections.map((s) => s.id)).toEqual(["r2", "r1"])
  expect(setSectionHeight(def, "r1", "l").sections[0]?.height).toBe("l")
  const removed = removeSection(def, "r1")
  expect(page(removed)).toEqual(["wide-start: s3 s4"])
  expect(removed.blocks.map((b) => b.id)).toEqual(["s3", "s4"])
})

test("a section is copied with what it holds, just after itself", () => {
  const def = duplicateSection(defaultDashboard(), "r1")
  expect(page(def)).toEqual(["wide-end: s1 s2", "wide-end: s5 s6", "wide-start: s3 s4"])
  expect(blockAt(def, "r3", 1)?.title).toBe("By status")
  expect(duplicateSection(def, "gone")).toBe(def)
})

test("a layout with fewer places sends what no longer fits to a section below", () => {
  const def = defaultDashboard()
  expect(page(setSectionLayout(def, "r1", "quarters"))[0]).toBe("quarters: s1 s2 - -")
  expect(page(setSectionLayout(def, "r1", "full"))).toEqual([
    "full: s1",
    "full: s2",
    "wide-start: s3 s4",
  ])
  // A free place is taken before anything leaves the section.
  const spread = moveBlock(setSectionLayout(def, "r1", "quarters"), "s2", "r1", 3)
  expect(page(setSectionLayout(spread, "r1", "halves"))[0]).toBe("halves: s1 s2")
  // Several that don't fit share one section.
  let four = setSectionLayout(def, "r1", "quarters")
  four = addBlock(addBlock(four, "r1", 2, "text"), "r1", 3, "stat")
  expect(page(setSectionLayout(four, "r1", "full"))[1]).toBe("thirds: s2 s5 s6")
  // Two that don't fit go side by side.
  const three = addBlock(setSectionLayout(def, "r1", "thirds"), "r1", 2, "text")
  expect(page(setSectionLayout(three, "r1", "full"))[1]).toBe("halves: s2 s5")
  expect(setSectionLayout(def, "gone", "full")).toBe(def)
})

test("a block is added to a free place only, then changed or removed", () => {
  const empty = addSection({ sections: [], blocks: [] }, "halves")
  const def = addBlock(empty, "r1", 1, "text")
  expect(page(def)).toEqual(["halves: - s1"])
  expect(addBlock(def, "r1", 1, "stat")).toBe(def)
  expect(addBlock(def, "r1", 2, "stat")).toBe(def)
  expect(addBlock(def, "gone", 0, "stat")).toBe(def)
  expect(updateBlock(def, "s1", { title: "Hi", id: "other" }).blocks[0]).toMatchObject({
    id: "s1",
    title: "Hi",
  })
  expect(removeBlock(def, "s1").blocks).toEqual([])
  const two = updateBlock(addBlock(def, "r1", 0, "stat"), "s2", { title: "Sum" })
  expect(two.blocks.map((b) => b.title)).toEqual(["Note", "Sum"])
  for (const kind of BLOCK_KINDS) expect(newBlock(def, kind, "r1", 0).kind).toBe(kind)
})

test("a block moved onto another changes places with it", () => {
  const def = defaultDashboard()
  expect(page(moveBlock(def, "s1", "r2", 1))).toEqual(["wide-end: s4 s2", "wide-start: s3 s1"])
  const free = setSectionLayout(def, "r2", "thirds")
  expect(page(moveBlock(free, "s1", "r2", 2))).toEqual(["wide-end: - s2", "thirds: s3 s4 s1"])
  for (const [id, section, slot] of [
    ["gone", "r1", 0],
    ["s1", "gone", 0],
    ["s1", "r1", 9],
    ["s1", "r1", 0],
  ] as const)
    expect(moveBlock(def, id, section, slot)).toBe(def)
})

test("a block is copied to a free place of its section, or to one of its own below", () => {
  const def = setSectionLayout(defaultDashboard(), "r1", "thirds")
  expect(page(duplicateBlock(def, "s1"))[0]).toBe("thirds: s1 s2 s5")
  const full = duplicateBlock(defaultDashboard(), "s1")
  expect(page(full)).toEqual(["wide-end: s1 s2", "full: s5", "wide-start: s3 s4"])
  expect(full.blocks.at(-1)?.title).toBe("Items (copy)")
  expect(duplicateBlock(def, "gone")).toBe(def)
})

test("each place is a list for drag and drop", () => {
  const lists = slotLists(setSectionLayout(defaultDashboard(), "r2", "thirds"))
  expect(lists[slotKey("r2", 1)]).toEqual(["s4"])
  expect(lists[slotKey("r2", 2)]).toEqual([])
  expect(slotOf(slotKey("r2", 2))).toEqual({ section: "r2", slot: 2 })
})

test("normalize finds a place for every block", () => {
  const def = defaultDashboard()
  const [first, second, third, fourth] = def.blocks as [
    DashboardDef["blocks"][number],
    DashboardDef["blocks"][number],
    DashboardDef["blocks"][number],
    DashboardDef["blocks"][number],
  ]
  const fixed = normalize({
    sections: def.sections,
    blocks: [first, { ...second, slot: 0 }, { ...third, section: "gone" }, { ...fourth, slot: 7 }],
  })
  // The place taken twice, the section that is gone and the place that isn't: the free ones first.
  expect(page(fixed)).toEqual(["wide-end: s1 s2", "wide-start: s3 s4"])
  const crowded = normalize({ sections: [], blocks: [first] })
  expect(page(crowded)).toEqual(["full: s1"])
})

test("a block shows its items as its view says, and a kind of view keeps its layout", () => {
  const fields = { status: field.select([{ value: "todo" }]) }
  const base = { id: "s1", title: "T", section: "r1", slot: 0 }
  expect(
    blockState({ ...base, kind: "board", view: "layout=chart&q=status:todo" }, fields),
  ).toMatchObject({ layout: "board", q: "status:todo" })
  expect(blockState({ ...base, kind: "stat" }, fields).aggregate).toEqual({ op: "count" })
  expect(blockState({ ...base, kind: "text" }, fields).q).toBe("")
  const def = defaultDashboard()
  expect(blockState(def.blocks[3] as (typeof def.blocks)[number], fields).chart?.type).toBe("pie")
})

test("a stored dashboard is read back, without what is not one of its parts", () => {
  const def = defaultDashboard()
  expect(parseDashboard(JSON.stringify(def))).toEqual(def)
  for (const json of [null, "{", "null", "{}", '{"sections":[]}'])
    expect(parseDashboard(json)).toBeUndefined()
  const odd = {
    sections: [...def.sections, null, { id: "x", layout: "gone", height: "m" }],
    blocks: [...def.blocks, null, { id: "y", kind: "gone", section: "r1", slot: 0 }],
  }
  expect(parseDashboard(JSON.stringify(odd))).toEqual(def)
})

test("the titles of a dashboard are in the language it is given", () => {
  const fr = createTranslator({ locale: "fr" })
  expect(defaultDashboard(fr).blocks.map((b) => b.title)).toEqual([
    "Éléments",
    "Par statut",
    "Derniers éléments",
    "Répartition",
  ])
  const def = addSection(defaultDashboard(), "full")
  const room = def.sections.at(-1)?.id as string
  const added = (kind: "text" | "stat" | "board") =>
    addBlock(def, room, 0, kind, fr).blocks.at(-1)?.title
  expect([added("text"), added("stat"), added("board")]).toEqual(["Note", "Chiffre", "Kanban"])
  // Without one, English as before.
  expect(addBlock(def, room, 0, "board").blocks.at(-1)?.title).toBe("Board")
})
