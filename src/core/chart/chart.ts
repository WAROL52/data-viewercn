/**
 * Chart exploration (Q5, Q22): the marks of a chart as one group with one Tab stop. Arrows move between
 * marks, level by level when the marks form a tree, and pressing a mark selects its category (to slice the view by it). The drawing is the SVG of
 * ADR 0003; this primitive only gives it keyboard, names and an agent interface.
 */
import {
  type ChangeDetails,
  createRovingFocus,
  definePrimitive,
  dispatch,
  selects,
} from "@ui-sdk/core"

/** Why a mark was selected. */
export type ChartSelectReason = "mark-press" | "imperative"

export type ChartSelectDetails = ChangeDetails<ChartSelectReason>

/** Where a mark is in a chart of levels. */
export interface ChartNode {
  level: number
  parent?: string
}

/**
 * The options `chart` takes. A component takes them as props on its root.
 * @experimental
 */
export interface ChartOptions {
  /** What each mark is, by key, like "Todo, Bugs: 5". The key is the category, or category and series. */
  descriptions?: Record<string, string>
  /** Names the chart for screen readers. */
  label?: string
  /** The level of each mark, and its parent: two arrows stay on a level, two change it. */
  tree?: Record<string, ChartNode> | undefined
  /** The levels are side by side, so Left and Right change level. */
  across?: boolean
  /** Runs when a mark is pressed. `details.cancel()` refuses it. */
  onMarkSelect?: (key: string, details: ChartSelectDetails) => void
}

type ChartState = {
  focused: string | null
  descriptions: Record<string, string>
  label: string | undefined
  tree: Record<string, ChartNode> | undefined
  across: boolean
}

/** Where a key goes among the marks of a tree; the mark itself at an edge. */
function levelMove(
  state: ChartState & { tree: Record<string, ChartNode> },
  key: string,
  marks: string[],
  from: string,
  rtl: boolean,
): string | undefined {
  const { tree, across } = state
  const { level, parent } = tree[from] as ChartNode
  const beside = marks.filter((m) => tree[m]?.level === level)
  const at = beside.indexOf(from)
  const [back, forth] = rtl ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"]
  const along = across ? ["ArrowUp", "ArrowDown"] : [back, forth]
  const depth = across ? [back, forth] : ["ArrowUp", "ArrowDown"]
  if (key === "Home") return beside[0]
  if (key === "End") return beside.at(-1)
  if (key === along[0]) return beside[at - 1] ?? from
  if (key === along[1]) return beside[at + 1] ?? from
  if (key === depth[0]) return parent ?? marks.find((m) => tree[m]?.level === level - 1) ?? from
  if (key !== depth[1]) return undefined
  // Down to its own children; where marks have no parent, to the next level's first.
  const below = marks.filter((m) => tree[m]?.level === level + 1)
  const own = below.find((m) => tree[m]?.parent === from)
  return own ?? (below.every((m) => tree[m]?.parent === undefined) ? below[0] : undefined) ?? from
}

/**
 * A chart's marks. Arrows move between them and Enter or Space selects one.
 * @experimental
 */
export const chart = definePrimitive({
  name: "chart",
  options: {
    descriptions: "value",
    label: "string",
    tree: "value",
    across: "boolean",
    onMarkSelect: "callback",
  },
  state: (options: ChartOptions): ChartState => ({
    focused: null,
    descriptions: options.descriptions ?? {},
    label: options.label,
    tree: options.tree,
    across: options.across ?? false,
  }),
  sync: (options) => ({
    descriptions: options.descriptions ?? {},
    label: options.label,
    tree: options.tree,
    across: options.across ?? false,
  }),
  api: (context) => {
    const roving = createRovingFocus<ChartState, { value: string }>(context, {
      slot: "mark",
      key: "focused",
      orientation: () => "both",
    })
    return {
      roving,
      /** Moves the focus for a key pressed on a mark. */
      keydown: (event: KeyboardEvent, el: HTMLElement, from: string): void => {
        const state = context.store.get()
        const { tree } = state
        // Without levels, and for the keys left to the browser, the arrows go through the marks.
        if (!tree || event.altKey || event.ctrlKey || event.metaKey) {
          roving.keydown(event, el)
          return
        }
        const marks = roving.items().map((item) => item.key)
        const rtl = getComputedStyle(el).direction === "rtl"
        const to = levelMove({ ...state, tree }, event.key, marks, from, rtl)
        if (to === undefined) return
        event.preventDefault()
        roving.focus(to)
      },
      /** Selects a mark, as a press on it does. */
      select: (key: string, details: { reason?: ChartSelectReason; event?: Event } = {}): boolean =>
        !dispatch(context, "onMarkSelect", key, {
          reason: details.reason ?? "imperative",
          event: details.event,
        }),
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({ "aria-label": state.label }),
    }),
    mark: slot<{ value: string }>({
      role: "button",
      focus: "roving",
      props: { value: "string" },
      selects: selects({ focused: ({ key }) => [key, null] }),
      attrs: (state, part) => ({
        "aria-label": state.descriptions[part.key] ?? part.key,
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }, event) => void api.select(key, { reason: "mark-press", event }),
      on: {
        keydown: (event, { el, api, key }) => api.keydown(event, el as HTMLElement, key),
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: ["select"] },
})
