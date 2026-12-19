/** Dashboard definition (Q23): rows with their own column count; sections span columns and rows. */
import type { Aggregate, ChartConfig, SortRule } from "./state.ts"

export const ROW_COLS = [1, 2, 3, 4, 6] as const
export type RowCols = (typeof ROW_COLS)[number]
export const ROW_HEIGHTS = ["s", "m", "l"] as const
export type RowHeight = (typeof ROW_HEIGHTS)[number]
export const SECTION_KINDS = ["chart", "stat", "table", "text"] as const
export type SectionKind = (typeof SECTION_KINDS)[number]
export const MAX_ROW_SPAN = 3

export interface DashRow {
  id: string
  cols: RowCols
  height: RowHeight
}
export interface DashSection {
  id: string
  kind: SectionKind
  title: string
  row: string
  /** Columns merged, 1 to the row's `cols`. */
  span: number
  /** Rows merged, 1 to 3. */
  rowSpan: number
  /** Filter applied on top of the dashboard's own. */
  q: string
  chart?: Partial<ChartConfig>
  stat?: { aggregate: Aggregate; label?: string }
  table?: { fields: string[]; limit: number; sort?: SortRule }
  text?: string
}
export interface DashboardDef {
  rows: DashRow[]
  sections: DashSection[]
}

/** The smallest id `${prefix}N` not used yet. */
function nextId(prefix: string, used: string[]): string {
  let n = 1
  while (used.includes(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}

/** Clamps spans to their row and row spans to the rows left, and rehomes orphan sections. */
export function normalize(def: DashboardDef): DashboardDef {
  const rows = def.rows.length
    ? def.rows
    : [{ id: "r1", cols: 3 as RowCols, height: "m" as RowHeight }]
  const sections = def.sections.map((s) => {
    const index = Math.max(
      0,
      rows.findIndex((r) => r.id === s.row),
    )
    const row = rows[index] as DashRow
    return {
      ...s,
      row: row.id,
      span: Math.min(Math.max(1, s.span), row.cols),
      rowSpan: Math.min(Math.max(1, s.rowSpan), MAX_ROW_SPAN, rows.length - index),
    }
  })
  return { rows, sections }
}

export function defaultDashboard(): DashboardDef {
  return {
    rows: [
      { id: "r1", cols: 3, height: "m" },
      { id: "r2", cols: 3, height: "m" },
    ],
    sections: [
      {
        id: "s1",
        kind: "stat",
        title: "Items",
        row: "r1",
        span: 1,
        rowSpan: 1,
        q: "",
        stat: { aggregate: { op: "count" } },
      },
      {
        id: "s2",
        kind: "chart",
        title: "By status",
        row: "r1",
        span: 2,
        rowSpan: 1,
        q: "",
        chart: { type: "stacked-column", flags: ["legend", "values"] },
      },
      {
        id: "s3",
        kind: "table",
        title: "Latest items",
        row: "r2",
        span: 2,
        rowSpan: 1,
        q: "",
        table: { fields: [], limit: 6 },
      },
      {
        id: "s4",
        kind: "chart",
        title: "Share",
        row: "r2",
        span: 1,
        rowSpan: 1,
        q: "",
        chart: { type: "pie", flags: ["legend", "legendValues", "donut"] },
      },
    ],
  }
}

export function addRow(
  def: DashboardDef,
  cols: RowCols = 3,
  height: RowHeight = "m",
): DashboardDef {
  return {
    ...def,
    rows: [
      ...def.rows,
      {
        id: nextId(
          "r",
          def.rows.map((r) => r.id),
        ),
        cols,
        height,
      },
    ],
  }
}

export function updateRow(
  def: DashboardDef,
  rowId: string,
  patch: Partial<Pick<DashRow, "cols" | "height">>,
): DashboardDef {
  return normalize({ ...def, rows: def.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) })
}

export function moveRow(def: DashboardDef, rowId: string, dir: -1 | 1): DashboardDef {
  const i = def.rows.findIndex((r) => r.id === rowId)
  const j = i + dir
  if (i < 0 || j < 0 || j >= def.rows.length) return def
  const rows = def.rows.slice()
  ;[rows[i], rows[j]] = [rows[j] as DashRow, rows[i] as DashRow]
  return normalize({ ...def, rows })
}

/** Removes a row; its sections move to the previous row (or the next one for the first). */
export function removeRow(def: DashboardDef, rowId: string): DashboardDef {
  const i = def.rows.findIndex((r) => r.id === rowId)
  if (i < 0 || def.rows.length === 1) return def
  const target = (def.rows[i === 0 ? 1 : i - 1] as DashRow).id
  return normalize({
    rows: def.rows.filter((r) => r.id !== rowId),
    sections: def.sections.map((s) => (s.row === rowId ? { ...s, row: target } : s)),
  })
}

export function newSection(def: DashboardDef, kind: SectionKind, rowId?: string): DashSection {
  const base = {
    id: nextId(
      "s",
      def.sections.map((s) => s.id),
    ),
    kind,
    row: rowId ?? (def.rows[def.rows.length - 1] as DashRow).id,
    span: 1,
    rowSpan: 1,
    q: "",
  }
  switch (kind) {
    case "chart":
      return { ...base, title: "Chart", chart: { type: "column", flags: ["values"] } }
    case "stat":
      return { ...base, title: "Stat", stat: { aggregate: { op: "count" } } }
    case "table":
      return { ...base, title: "Table", table: { fields: [], limit: 6 } }
    default:
      return { ...base, title: "Note", text: "" }
  }
}

export function addSection(def: DashboardDef, kind: SectionKind, rowId?: string): DashboardDef {
  return normalize({ ...def, sections: [...def.sections, newSection(def, kind, rowId)] })
}

export function updateSection(
  def: DashboardDef,
  id: string,
  patch: Partial<DashSection>,
): DashboardDef {
  return normalize({
    ...def,
    sections: def.sections.map((s) => (s.id === id ? { ...s, ...patch, id } : s)),
  })
}

export function removeSection(def: DashboardDef, id: string): DashboardDef {
  return { ...def, sections: def.sections.filter((s) => s.id !== id) }
}

export function duplicateSection(def: DashboardDef, id: string): DashboardDef {
  const i = def.sections.findIndex((s) => s.id === id)
  if (i < 0) return def
  const source = def.sections[i] as DashSection
  const copy = {
    ...structuredClone(source),
    id: nextId(
      "s",
      def.sections.map((s) => s.id),
    ),
    title: `${source.title} (copy)`,
  }
  const sections = def.sections.slice()
  sections.splice(i + 1, 0, copy)
  return { ...def, sections }
}

/** Moves a section to a row, before another section of that row (or at the end). */
export function moveSection(
  def: DashboardDef,
  id: string,
  rowId: string,
  beforeId?: string,
): DashboardDef {
  const section = def.sections.find((s) => s.id === id)
  if (!section || !def.rows.some((r) => r.id === rowId) || id === beforeId) return def
  const rest = def.sections.filter((s) => s.id !== id)
  const moved = { ...section, row: rowId }
  let at = beforeId ? rest.findIndex((s) => s.id === beforeId) : -1
  if (at < 0) {
    const last = rest.map((s) => s.row).lastIndexOf(rowId)
    at = last < 0 ? rest.length : last + 1
  }
  rest.splice(at, 0, moved)
  return normalize({ ...def, sections: rest })
}

/** Swaps a section with its neighbour in the same row (the keyboard way to reorder). */
export function shiftSection(def: DashboardDef, id: string, dir: -1 | 1): DashboardDef {
  const section = def.sections.find((s) => s.id === id)
  if (!section) return def
  const peers = def.sections.filter((s) => s.row === section.row)
  const other = peers[peers.indexOf(section) + dir]
  if (!other) return def
  const sections = def.sections.slice()
  const a = sections.indexOf(section)
  const b = sections.indexOf(other)
  ;[sections[a], sections[b]] = [other, section]
  return { ...def, sections }
}

/** The section ids of every row, in order: the lists a drag and drop works on. */
export function dashboardLists(def: DashboardDef): Record<string, string[]> {
  return Object.fromEntries(
    def.rows.map((row) => [row.id, def.sections.filter((s) => s.row === row.id).map((s) => s.id)]),
  )
}

/** The dashboard after sections moved between rows or inside one, from the lists a drag and drop made. */
export function applyDashboardLists(
  def: DashboardDef,
  lists: Record<string, string[]>,
): DashboardDef {
  const byId = new Map(def.sections.map((s) => [s.id, s]))
  const sections = def.rows.flatMap((row) =>
    (lists[row.id] ?? []).flatMap((id) => {
      const section = byId.get(id)
      return section ? [{ ...section, row: row.id }] : []
    }),
  )
  return normalize({ ...def, sections })
}
