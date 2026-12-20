/**
 * The view hub (Q6, Q13): the whole state of a data viewer as one controlled value. The URL, a saved
 * view or an agent all go through its change callback, so every way of changing the view reports a
 * `reason` and a `source`.
 */
import { type ChangeDetails, createChange, definePrimitive } from "@ui-sdk/core"
import {
  CHART_TYPES,
  type ChartConfig,
  defaultState,
  LAYOUTS,
  type Layout,
  type SortRule,
  TABLE_LINES,
  type TableLines,
  type ViewState,
  ZOOMS,
  type Zoom,
} from "../../model/state.ts"
import { nextSort } from "../../model/table.ts"

/** Why the view changed. */
export type ViewerChangeReason =
  | "layout-press"
  | "query-submit"
  | "sort-press"
  | "zoom-press"
  | "lines-press"
  | "group-change"
  | "columns-change"
  | "query-input"
  | "sum-change"
  | "chart-change"
  | "slice-change"
  | "item-open"
  | "item-close"
  | "view-select"
  | "view-default"
  | "imperative"

export type ViewerChangeDetails = ChangeDetails<ViewerChangeReason>

/**
 * The options `viewer` takes. A component takes them as props on its root.
 * @experimental
 */
export interface ViewerOptions {
  /** The view. Pass it to control the viewer, for example from the URL. */
  value?: ViewState
  /** The view at first, when uncontrolled. */
  defaultValue?: ViewState
  /** Runs when the view wants to change. `details.cancel()` refuses it. */
  onValueChange?: (value: ViewState, details: ViewerChangeDetails) => void
  /** Names the viewer for screen readers. */
  label?: string
}

type ViewerState = {
  value: ViewState
  label: string | undefined
}

type Reasoned = { reason?: ViewerChangeReason; event?: Event }

/**
 * The state of a data viewer: layout, search, sort, group, slice, the open item and the saved view.
 * @experimental
 */
export const viewer = definePrimitive({
  name: "viewer",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    label: "string",
  },
  controlled: ["value"],
  state: (options: ViewerOptions): ViewerState => ({
    value: options.value ?? options.defaultValue ?? defaultState(),
    label: options.label,
  }),
  sync: (options) => ({
    ...(options.value === undefined ? {} : { value: options.value }),
    label: options.label,
  }),
  api: (context) => {
    const change = createChange(context)
    const read = (): ViewState => context.store.get().value
    const set = (
      next: ViewState,
      details: Required<Pick<Reasoned, "reason">> & Reasoned,
    ): boolean => change("value", next, details)
    const update =
      (patch: (current: ViewState) => ViewState, reason: ViewerChangeReason) =>
      (options: Reasoned = {}): boolean =>
        set(patch(read()), { ...options, reason: options.reason ?? reason })
    return {
      /** Replaces the whole view, as selecting a saved view does. */
      apply: (next: ViewState, options: Reasoned = {}): boolean =>
        set(next, { ...options, reason: options.reason ?? "view-select" }),
      /** Shows one of the layouts. Anything else is refused. */
      setLayout: (layout: string, options: Reasoned = {}): boolean =>
        LAYOUTS.includes(layout as Layout) &&
        update((v) => ({ ...v, layout: layout as Layout }), "layout-press")(options),
      /** Sets the search and filter text. */
      setQuery: (q: string, options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, q }), "query-submit")(options),
      /** Chooses the fields shown, in their order, or all of them with none. */
      setFields: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { fields: _, ...rest } = v
          return keys.length > 0 ? { ...rest, fields: keys } : rest
        }, "columns-change")(options),
      /** Sorts by a field, cycling ascending, descending and off, as a header press does. */
      sortBy: (field: string, options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, sort: nextSort(v.sort, field) }), "sort-press")(options),
      /** Sorts by one field in a direction, or removes the sort with an empty field. */
      setSort: (field: string, dir: "asc" | "desc" = "asc", options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, sort: field ? [{ field, dir }] : [] }), "sort-press")(options),
      /** Sorts by these fields in turn, or removes the sort with none. */
      setSorts: (sort: SortRule[], options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, sort }), "sort-press")(options),
      /** Chooses the date fields whose days mark the roadmap. */
      setMarkers: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { markers: _, ...rest } = v
          return keys.length > 0 ? { ...rest, markers: keys } : rest
        }, "columns-change")(options),
      /** Chooses the date field of one end of the roadmap's bars, or none with an empty string. */
      setDateField: (end: "start" | "end", field: string, options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, [end]: field }), "columns-change")(options),
      /** Shows the roadmap's titles whole, or cut to the column. */
      setFullTitles: (on: boolean, options: Reasoned = {}): boolean =>
        update((v) => {
          const { fullTitles: _, ...rest } = v
          return on ? { ...rest, fullTitles: true } : rest
        }, "columns-change")(options),
      /** Shows the dates of the roadmap's items beside their titles. */
      setShowDates: (on: boolean, options: Reasoned = {}): boolean =>
        update((v) => {
          const { showDates: _, ...rest } = v
          return on ? { ...rest, showDates: true } : rest
        }, "columns-change")(options),
      /** Changes parts of the chart's configuration; an empty group or slice limit removes it. */
      setChart: (patch: Partial<ChartConfig>, options: Reasoned = {}): boolean =>
        (patch.type === undefined || CHART_TYPES.includes(patch.type)) &&
        update((v) => {
          // An empty one is left out.
          const chart = { ...v.chart, ...patch }
          for (const key of ["group", "third", "maxSlices", "target", "bucket"] as const)
            if (!chart[key]) delete chart[key]
          if (chart.variant === "default") delete chart.variant
          if (chart.period === "max") delete chart.period
          return { ...v, chart }
        }, "chart-change")(options),
      /** Sets the roadmap's time scale. Anything else is refused. */
      setZoom: (zoom: string, options: Reasoned = {}): boolean =>
        ZOOMS.includes(zoom as Zoom) &&
        update((v) => ({ ...v, zoom: zoom as Zoom }), "zoom-press")(options),
      /** Draws the table's separators between rows, columns or both. Anything else is refused. */
      setLines: (lines: string, options: Reasoned = {}): boolean =>
        TABLE_LINES.includes(lines as TableLines) &&
        update((v) => {
          const { lines: _, ...rest } = v
          return lines === "rows" ? rest : { ...rest, lines: lines as TableLines }
        }, "lines-press")(options),
      /** Groups by a field, or by none with an empty string. */
      setGroup: (field: string, options: Reasoned = {}): boolean =>
        update((v) => {
          const { group: _, closed: _c, ...rest } = v
          return field ? { ...rest, group: field } : rest
        }, "group-change")(options),
      /** Closes these groups and opens the others. */
      setClosed: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { closed: _, ...rest } = v
          return keys.length > 0 ? { ...rest, closed: keys } : rest
        }, "group-change")(options),
      /** Chooses the board's columns, or their default with an empty string. */
      setColumns: (field: string, options: Reasoned = {}): boolean =>
        update((v) => {
          const { columns: _, limits: _l, hidden: _h, columnOrder: _o, ...rest } = v
          return field ? { ...rest, columns: field } : rest
        }, "columns-change")(options),
      /** Sets how many cards a column of the board should hold at most, or removes it with 0. */
      setColumnLimit: (column: string, limit: number, options: Reasoned = {}): boolean =>
        update((v) => {
          const { limits: all, ...rest } = v
          const { [column]: _, ...others } = all ?? {}
          const limits = limit > 0 ? { ...others, [column]: Math.floor(limit) } : others
          return Object.keys(limits).length > 0 ? { ...rest, limits } : rest
        }, "columns-change")(options),
      /** Orders the board's columns by their keys, or restores the field's order with none. */
      setColumnOrder: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { columnOrder: _, ...rest } = v
          return keys.length > 0 ? { ...rest, columnOrder: keys } : rest
        }, "columns-change")(options),
      /** Hides these columns of the board and shows the others. */
      setHiddenColumns: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { hidden: _, ...rest } = v
          return keys.length > 0 ? { ...rest, hidden: keys } : rest
        }, "columns-change")(options),
      /** Chooses the fields on the board's cards, or their default with none. */
      setCardFields: (keys: string[], options: Reasoned = {}): boolean =>
        update((v) => {
          const { cardFields: _, ...rest } = v
          return keys.length > 0 ? { ...rest, cardFields: keys } : rest
        }, "columns-change")(options),
      /** Sums a number field in the counters, or counts items with an empty string. */
      setSum: (field: string, options: Reasoned = {}): boolean =>
        update(
          (v) => ({ ...v, aggregate: field ? { op: "sum", field } : { op: "count" } }),
          "sum-change",
        )(options),
      /**
       * Slices by a field: one of its values (`""` for the items without one), or all of them
       * without a value. An empty field clears the slice.
       */
      setSlice: (field: string, value?: string, options: Reasoned = {}): boolean =>
        update((v) => {
          const { slice: _s, sliceValue: _v, ...rest } = v
          if (!field) return rest
          return { ...rest, slice: field, ...(value === undefined ? {} : { sliceValue: value }) }
        }, "slice-change")(options),
      /** Opens an item in the detail panel. */
      openItem: (id: string, options: Reasoned = {}): boolean =>
        update((v) => ({ ...v, item: id }), "item-open")(options),
      /** Closes the detail panel. */
      closeItem: (options: Reasoned = {}): boolean =>
        update((v) => {
          const { item: _, ...rest } = v
          return rest
        }, "item-close")(options),
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "aria-label": state.label,
        "data-layout": state.value.layout,
      }),
    }),
  }),
  agent: {
    actions: [
      "setLayout",
      "setQuery",
      "sortBy",
      "setSort",
      "setSorts",
      "setMarkers",
      "setDateField",
      "setFullTitles",
      "setShowDates",
      "setZoom",
      "setLines",
      "setGroup",
      "setClosed",
      "setColumns",
      "setColumnLimit",
      "setHiddenColumns",
      "setColumnOrder",
      "setCardFields",
      "setFields",
      "setSum",
      "setChart",
      "setSlice",
      "openItem",
      "closeItem",
    ],
  },
})
