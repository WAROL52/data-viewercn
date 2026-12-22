/** Dashboard definition (Q23): a page of sections, each cut into places by a layout that hold blocks. */
import type { Fields } from "./fields"
import type { Translator } from "./i18n"
import { defaultState, parseState, type ViewState } from "./state"
import { viewParams } from "./store"

export const SECTION_LAYOUTS = [
  "full",
  "halves",
  "wide-start",
  "wide-end",
  "thirds",
  "side-stack",
  "stack-side",
  "quarters",
  // Cut across: bands, and a band of three cards over or under a wide one.
  "bands",
  "three-bands",
  "top-band",
  "cards-top",
  "cards-bottom",
  "cards-side",
  "six",
] as const
export type SectionLayout = (typeof SECTION_LAYOUTS)[number]

/** A place in a section, on its grid of six columns by six rows. */
export interface Slot {
  col: number
  cols: number
  row: number
  rows: number
}

const at = (col: number, cols: number, row = 1, rows = 6): Slot => ({ col, cols, row, rows })
/** Three cards side by side, a third of the height. */
const cards = (row: number): Slot[] => [1, 3, 5].map((col) => at(col, 2, row, 2))

/** The places of each layout, in the order they are read. */
export const SLOTS: Record<SectionLayout, Slot[]> = {
  full: [at(1, 6)],
  halves: [at(1, 3), at(4, 3)],
  "wide-start": [at(1, 4), at(5, 2)],
  "wide-end": [at(1, 2), at(3, 4)],
  thirds: [at(1, 2), at(3, 2), at(5, 2)],
  "side-stack": [at(1, 3), at(4, 3, 1, 3), at(4, 3, 4, 3)],
  "stack-side": [at(1, 3, 1, 3), at(4, 3), at(1, 3, 4, 3)],
  quarters: [at(1, 3, 1, 3), at(4, 3, 1, 3), at(1, 3, 4, 3), at(4, 3, 4, 3)],
  bands: [at(1, 6, 1, 3), at(1, 6, 4, 3)],
  "three-bands": [at(1, 6, 1, 2), at(1, 6, 3, 2), at(1, 6, 5, 2)],
  "top-band": [at(1, 6, 1, 2), at(1, 6, 3, 4)],
  "cards-top": [...cards(1), at(1, 6, 3, 4)],
  "cards-bottom": [at(1, 6, 1, 4), ...cards(5)],
  "cards-side": [at(1, 4), at(5, 2, 1, 2), at(5, 2, 3, 2), at(5, 2, 5, 2)],
  six: [1, 4].flatMap((row) => [1, 3, 5].map((col) => at(col, 2, row, 3))),
}

export const SECTION_HEIGHTS = ["s", "m", "l"] as const
export type SectionHeight = (typeof SECTION_HEIGHTS)[number]
export const BLOCK_KINDS = ["table", "board", "roadmap", "chart", "stat", "text"] as const
export type BlockKind = (typeof BLOCK_KINDS)[number]

export interface DashSection {
  id: string
  layout: SectionLayout
  height: SectionHeight
}
export interface DashBlock {
  id: string
  kind: BlockKind
  title: string
  section: string
  /** Which place of the section's layout it fills. */
  slot: number
  /**
   * How the block shows the items, as URL params (`layout=board&q=...`), like a saved view. Its
   * filter applies on top of the dashboard's own.
   */
  view?: string
  text?: string
}
export interface DashboardDef {
  /** From the top of the page down. */
  sections: DashSection[]
  blocks: DashBlock[]
}

/** The smallest id `${prefix}N` not used yet. */
function nextId(prefix: string, used: { id: string }[]): string {
  let n = 1
  while (used.some((u) => u.id === `${prefix}${n}`)) n++
  return `${prefix}${n}`
}

export const blockAt = (def: DashboardDef, section: string, slot: number): DashBlock | undefined =>
  def.blocks.find((b) => b.section === section && b.slot === slot)

const freeSlots = (def: DashboardDef, section: DashSection): number[] =>
  SLOTS[section.layout].map((_, i) => i).filter((i) => !blockAt(def, section.id, i))

/** The layout that holds that many blocks side by side. */
const layoutFor = (count: number): SectionLayout =>
  count === 1 ? "full" : count === 2 ? "halves" : "thirds"

export function addSection(def: DashboardDef, layout: SectionLayout, index?: number): DashboardDef {
  const section: DashSection = { id: nextId("r", def.sections), layout, height: "m" }
  const sections = def.sections.slice()
  sections.splice(index ?? sections.length, 0, section)
  return { ...def, sections }
}

/** Blocks without a place go to sections of their own, three at most in each, after `index`. */
function lodge(def: DashboardDef, homeless: DashBlock[], index: number): DashboardDef {
  let next = def
  for (let i = 0; i < homeless.length; i += 3) {
    const group = homeless.slice(i, i + 3)
    const id = nextId("r", next.sections)
    next = addSection(next, layoutFor(group.length), index + i / 3)
    next = {
      ...next,
      blocks: [...next.blocks, ...group.map((b, slot) => ({ ...b, section: id, slot }))],
    }
  }
  return next
}

/** Gives every block a place of its own: a free one, or in a new section at the end. */
export function normalize(def: DashboardDef): DashboardDef {
  let next: DashboardDef = { sections: def.sections, blocks: [] }
  const homeless: DashBlock[] = []
  for (const block of def.blocks) {
    const section = def.sections.find((s) => s.id === block.section)
    if (section && SLOTS[section.layout][block.slot] && !blockAt(next, block.section, block.slot))
      next = { ...next, blocks: [...next.blocks, block] }
    else homeless.push(block)
  }
  const left: DashBlock[] = []
  for (const block of homeless) {
    const section = next.sections.find((s) => freeSlots(next, s).length > 0)
    if (section) {
      const slot = freeSlots(next, section)[0] as number
      next = { ...next, blocks: [...next.blocks, { ...block, section: section.id, slot }] }
    } else left.push(block)
  }
  return lodge(next, left, next.sections.length)
}

export function removeSection(def: DashboardDef, id: string): DashboardDef {
  return {
    sections: def.sections.filter((s) => s.id !== id),
    blocks: def.blocks.filter((b) => b.section !== id),
  }
}

export function duplicateSection(def: DashboardDef, id: string): DashboardDef {
  const index = def.sections.findIndex((s) => s.id === id)
  if (index < 0) return def
  const source = def.sections[index] as DashSection
  const copy = { ...source, id: nextId("r", def.sections) }
  const sections = def.sections.slice()
  sections.splice(index + 1, 0, copy)
  const blocks = def.blocks.slice()
  for (const block of def.blocks.filter((b) => b.section === id))
    blocks.push({ ...structuredClone(block), id: nextId("s", blocks), section: copy.id })
  return { sections, blocks }
}

/** The sections in the order of `ids`; those left out keep theirs, after. */
export function orderSections(def: DashboardDef, ids: string[]): DashboardDef {
  const rank = (id: string): number => (ids.includes(id) ? ids.indexOf(id) : ids.length)
  return { ...def, sections: def.sections.slice().sort((a, b) => rank(a.id) - rank(b.id)) }
}

export function setSectionHeight(
  def: DashboardDef,
  id: string,
  height: SectionHeight,
): DashboardDef {
  return { ...def, sections: def.sections.map((s) => (s.id === id ? { ...s, height } : s)) }
}

/** Changes a section's layout: what no longer fits takes a free place, else goes just below. */
export function setSectionLayout(
  def: DashboardDef,
  id: string,
  layout: SectionLayout,
): DashboardDef {
  const index = def.sections.findIndex((s) => s.id === id)
  if (index < 0) return def
  const count = SLOTS[layout].length
  const out = def.blocks
    .filter((b) => b.section === id && b.slot >= count)
    .sort((a, b) => a.slot - b.slot)
  let next: DashboardDef = {
    sections: def.sections.map((s) => (s.id === id ? { ...s, layout } : s)),
    blocks: def.blocks.filter((b) => !out.includes(b)),
  }
  const free = freeSlots(next, next.sections[index] as DashSection)
  next = {
    ...next,
    blocks: [
      ...next.blocks,
      ...out.slice(0, free.length).map((b, i) => ({ ...b, slot: free[i] as number })),
    ],
  }
  return lodge(next, out.slice(free.length), index + 1)
}

export function newBlock(
  def: DashboardDef,
  kind: BlockKind,
  section: string,
  slot: number,
  t?: Translator,
): DashBlock {
  const base = { id: nextId("s", def.blocks), kind, section, slot }
  if (kind === "text") return { ...base, title: t?.("dashboard.note") ?? "Note", text: "" }
  const title = t
    ? t(kind === "stat" ? "dashboard.stat" : `layout.${kind}`)
    : `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`
  return { ...base, title, view: kind === "stat" ? "" : blockView({ layout: kind }) }
}

/** The params of a view that differs from the default by `patch`. */
const blockView = (patch: Partial<ViewState>): string => viewParams({ ...defaultState(), ...patch })

/** The state a block shows the items with. A kind of view keeps its layout, whatever was stored. */
export function blockState(block: DashBlock, fields: Fields): ViewState {
  const state = parseState(new URLSearchParams(block.view), fields)
  return block.kind === "stat" || block.kind === "text" ? state : { ...state, layout: block.kind }
}

/** Whether a section has that place. */
const hasSlot = (def: DashboardDef, section: string, slot: number): boolean =>
  def.sections.some((s) => s.id === section && SLOTS[s.layout][slot] !== undefined)

export function addBlock(
  def: DashboardDef,
  section: string,
  slot: number,
  kind: BlockKind,
  t?: Translator,
): DashboardDef {
  if (!hasSlot(def, section, slot) || blockAt(def, section, slot)) return def
  return { ...def, blocks: [...def.blocks, newBlock(def, kind, section, slot, t)] }
}

export function updateBlock(
  def: DashboardDef,
  id: string,
  patch: Partial<DashBlock>,
): DashboardDef {
  return { ...def, blocks: def.blocks.map((b) => (b.id === id ? { ...b, ...patch, id } : b)) }
}

export function removeBlock(def: DashboardDef, id: string): DashboardDef {
  return { ...def, blocks: def.blocks.filter((b) => b.id !== id) }
}

/** Moves a block to a place; whatever filled it takes the place left. */
export function moveBlock(
  def: DashboardDef,
  id: string,
  section: string,
  slot: number,
): DashboardDef {
  const block = def.blocks.find((b) => b.id === id)
  if (!block || !hasSlot(def, section, slot)) return def
  const other = blockAt(def, section, slot)
  if (other === block) return def
  return {
    ...def,
    blocks: def.blocks.map((b) => {
      if (b === block) return { ...b, section, slot }
      return b === other ? { ...b, section: block.section, slot: block.slot } : b
    }),
  }
}

export function duplicateBlock(def: DashboardDef, id: string): DashboardDef {
  const source = def.blocks.find((b) => b.id === id)
  if (!source) return def
  const copy = {
    ...structuredClone(source),
    id: nextId("s", def.blocks),
    title: `${source.title} (copy)`,
  }
  const index = def.sections.findIndex((s) => s.id === source.section)
  const [slot] = freeSlots(def, def.sections[index] as DashSection)
  if (slot === undefined) return lodge(def, [copy], index + 1)
  return { ...def, blocks: [...def.blocks, { ...copy, slot }] }
}

/** How a place is named for drag and drop. */
export const slotKey = (section: string, slot: number): string => `${section}:${slot}`

export function slotOf(key: string): { section: string; slot: number } {
  const [section, slot] = key.split(":") as [string, string]
  return { section, slot: Number(slot) }
}

/** What each place holds: the lists a drag and drop works on. */
export function slotLists(def: DashboardDef): Record<string, string[]> {
  return Object.fromEntries(
    def.sections.flatMap((s) =>
      SLOTS[s.layout].map((_, i) => {
        const block = blockAt(def, s.id, i)
        return [slotKey(s.id, i), block ? [block.id] : []]
      }),
    ),
  )
}

/** The dashboard to start from; its titles are in the language of `t` when one is given. */
export function defaultDashboard(t?: Translator): DashboardDef {
  const say = (key: "items" | "byStatus" | "latest" | "share", fallback: string): string =>
    t?.(`dashboard.${key}`) ?? fallback
  return {
    sections: [
      { id: "r1", layout: "wide-end", height: "m" },
      { id: "r2", layout: "wide-start", height: "m" },
    ],
    blocks: [
      { id: "s1", kind: "stat", title: say("items", "Items"), section: "r1", slot: 0, view: "" },
      {
        id: "s2",
        kind: "chart",
        title: say("byStatus", "By status"),
        section: "r1",
        slot: 1,
        view: blockView({
          layout: "chart",
          chart: { type: "stacked-column", flags: ["legend", "values"] },
        }),
      },
      {
        id: "s3",
        kind: "table",
        title: say("latest", "Latest items"),
        section: "r2",
        slot: 0,
        view: blockView({ layout: "table" }),
      },
      {
        id: "s4",
        kind: "chart",
        title: say("share", "Share"),
        section: "r2",
        slot: 1,
        view: blockView({
          layout: "chart",
          chart: { type: "pie", flags: ["legend", "legendValues", "donut"] },
        }),
      },
    ],
  }
}

/**
 * A dashboard kept as JSON, checked: what is not a section or a block is left out. `undefined` when
 * there is no dashboard in it.
 */
export function parseDashboard(json: string | null): DashboardDef | undefined {
  let data: Partial<DashboardDef>
  try {
    data = JSON.parse(json ?? "") as Partial<DashboardDef>
  } catch {
    return undefined
  }
  if (!Array.isArray(data?.sections) || !Array.isArray(data.blocks)) return undefined
  const sections = data.sections.filter(
    (s) => SECTION_LAYOUTS.includes(s?.layout) && SECTION_HEIGHTS.includes(s.height),
  )
  const blocks = data.blocks.filter(
    (b) => BLOCK_KINDS.includes(b?.kind) && sections.some((s) => s.id === b.section),
  )
  return normalize({ sections, blocks })
}
