/**
 * Chart exploration (Q5, Q22): the marks of a chart as one group with one Tab stop. Arrows move between
 * marks, and pressing a mark selects its category (to slice the view by it). The drawing is the SVG of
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

/**
 * The options `chart` takes. A component takes them as props on its root.
 * @experimental
 */
export interface ChartOptions {
  /** What each mark is, by key, like "Todo, Bugs: 5". The key is the category, or category and series. */
  descriptions?: Record<string, string>
  /** Names the chart for screen readers. */
  label?: string
  /** Runs when a mark is pressed. `details.cancel()` refuses it. */
  onMarkSelect?: (key: string, details: ChartSelectDetails) => void
}

type ChartState = {
  focused: string | null
  descriptions: Record<string, string>
  label: string | undefined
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
    onMarkSelect: "callback",
  },
  state: (options: ChartOptions): ChartState => ({
    focused: null,
    descriptions: options.descriptions ?? {},
    label: options.label,
  }),
  sync: (options) => ({ descriptions: options.descriptions ?? {}, label: options.label }),
  api: (context) => ({
    roving: createRovingFocus<ChartState, { value: string }>(context, {
      slot: "mark",
      key: "focused",
      orientation: () => "both",
    }),
    /** Selects a mark, as a press on it does. */
    select: (key: string, details: { reason?: ChartSelectReason; event?: Event } = {}): boolean =>
      !dispatch(context, "onMarkSelect", key, {
        reason: details.reason ?? "imperative",
        event: details.event,
      }),
  }),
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
        keydown: (event, { el, api }) => api.roving.keydown(event, el as HTMLElement),
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: ["select"] },
})
