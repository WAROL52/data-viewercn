/**
 * Roadmap interaction (Q19): bars on tracks, moved and resized by pointer, keyboard or agent.
 * Built on `createSpans`; the model layer turns items into spans and spans back into item patches.
 */
import {
  type ChangeDetails,
  createChange,
  createSpans,
  definePrimitive,
  type Span,
  type SpanAction,
  type SpansDraft,
  stackSpans,
} from "@ui-sdk/core"

/** A bar on a track, in days. `end` is exclusive. */
export interface RoadmapSpan extends Span {
  title: string
}

/** Why the bars changed. */
export type RoadmapChangeReason = "drag" | "move-key" | "remove-press" | "imperative"

export type RoadmapChangeDetails = ChangeDetails<RoadmapChangeReason> & {
  /** The bar that changed. */
  id: string
  action: SpanAction
}

/**
 * The options `roadmap` takes. A component takes them as props on its root.
 * @experimental
 */
export interface RoadmapOptions {
  /** The bars. Pass them to control the roadmap. */
  spans?: RoadmapSpan[]
  /** The bars at first, when uncontrolled. */
  defaultSpans?: RoadmapSpan[]
  /** Runs when a bar wants to change. `details.cancel()` refuses it. */
  onSpansChange?: (spans: RoadmapSpan[], details: RoadmapChangeDetails) => void
  /** Runs when a bar is pressed, or Enter is pressed on it. */
  onOpen?: (id: string) => void
  /**
   * Runs on Up and Down instead of moving the bar to the next track, when tracks are not what the
   * bar should change: `step` is -1 or 1.
   */
  onShift?: (id: string, step: number) => void
  /** The bar a press or a drag on an empty track draws, or `null` to draw none. */
  create?: (span: Span) => RoadmapSpan | null
  /** How many days a press on an empty track draws. */
  size?: number
  /** First and last day of the scale, as day numbers. `max` is exclusive. */
  min?: number
  max?: number
  /** The tracks, in the order the arrow keys go through them. */
  tracks?: string[]
  /** Names the roadmap for screen readers. */
  label?: string
  /** What screen readers call a bar, like "Login, Ana, Mar 1 to Mar 10". */
  describe?: (span: RoadmapSpan) => string
  /** Bars that can't be changed. */
  readOnly?: boolean
}

type RoadmapState = {
  spans: RoadmapSpan[]
  draft: SpansDraft<RoadmapSpan> | null
  min: number
  max: number
  tracks: string[]
  label: string | undefined
  describe: ((span: RoadmapSpan) => string) | undefined
  readOnly: boolean
}

const KEYS = ["Enter", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Delete", "Backspace"]

/**
 * A roadmap: tracks hold bars. Arrow keys move the focused bar, Shift with an arrow
 * resizes its end, Enter or a press opens it, Delete removes it, and a drag moves it or pulls an edge.
 * @experimental
 */
export const roadmap = definePrimitive({
  name: "roadmap",
  options: {
    spans: "value",
    defaultSpans: "value",
    onSpansChange: "callback",
    onOpen: "callback",
    onShift: "callback",
    create: "callback",
    size: "number",
    min: "number",
    max: "number",
    tracks: "value",
    label: "string",
    describe: "value",
    readOnly: "boolean",
  },
  controlled: ["spans"],
  state: (options: RoadmapOptions): RoadmapState => ({
    spans: options.spans ?? options.defaultSpans ?? [],
    draft: null,
    min: options.min ?? 0,
    max: options.max ?? 0,
    tracks: options.tracks ?? [],
    label: options.label,
    describe: options.describe,
    readOnly: options.readOnly ?? false,
  }),
  sync: (options) => ({
    ...(options.spans === undefined ? {} : { spans: options.spans }),
    ...(options.min === undefined ? {} : { min: options.min }),
    ...(options.max === undefined ? {} : { max: options.max }),
    ...(options.tracks === undefined ? {} : { tracks: options.tracks }),
    label: options.label,
    describe: options.describe,
    readOnly: options.readOnly ?? false,
  }),
  api: (context) => {
    const change = createChange(context)
    const spans = createSpans<RoadmapState, RoadmapSpan>(context, {
      key: "spans",
      draft: "draft",
      set: (value, details) => change("spans", value, details),
      axis: "x",
      min: () => context.store.get().min,
      max: () => context.store.get().max,
      tracks: () => context.store.get().tracks,
      step: () => 1,
      create: (span) => context.options().create?.(span) ?? null,
      size: () => context.options().size,
      disabled: () => context.store.get().readOnly,
      label: (span) => context.store.get().describe?.(span) ?? span.title,
    })
    return {
      spans,
      /** Sets both ends of a bar at once, for a form, a menu or an agent. */
      setDates: (id: string, start: number, end: number): boolean =>
        spans.update(id, { start, end }),
      /** Opens a bar. */
      open: (id: string): void => context.options().onOpen?.(id),
      /** Carries a bar away with Up or Down, if the roadmap says where that goes. */
      shift: (id: string, key: string): boolean => {
        const { onShift } = context.options()
        if (!onShift || (key !== "ArrowUp" && key !== "ArrowDown")) return false
        onShift(id, key === "ArrowUp" ? -1 : 1)
        return true
      },
      /** Removes a bar. */
      remove: (id: string): boolean => spans.remove(id),
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({ "aria-label": state.label }),
    }),
    track: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key, api }) => {
        const lanes = Math.max(
          1,
          ...[...stackSpans(api.spans.spansOn(state, key)).values()].map((l) => l.lanes),
        )
        return {
          "data-lanes": String(lanes),
          style: `position:relative;user-select:none;--dv-lanes:${lanes}`,
        }
      },
      on: {
        // A finger on a track scrolls the timeline.
        pointerdown: (event, { api, key }) => {
          if (event.pointerType !== "touch") api.spans.trackPointerdown(event, key)
        },
      },
      bind: (el, { api, key }) => api.spans.bindTrack(el, key),
    }),
    bar: slot<{ value: string }>({
      role: "group",
      keys: KEYS,
      props: { value: "string" },
      attrs: (state, { api, key }) => {
        const span = api.spans.spans(state).find((other) => other.id === key)
        if (!span) return {}
        const lane = stackSpans(api.spans.spansOn(state, span.track)).get(key)
        return {
          ...api.spans.spanAttrs(state, key),
          tabindex: "0",
          "aria-roledescription": "roadmap bar",
          "aria-label": state.describe?.(span) ?? span.title,
          style: api.spans.spanStyle(span, lane),
        }
      },
      press: ({ api, key }) => api.open(key),
      on: {
        pointerdown: (event, { api, key }) => api.spans.spanPointerdown(event, key),
        keydown: (event, { api, key }) => {
          if (api.shift(key, event.key)) {
            event.preventDefault()
            return true
          }
          if (event.key !== "Enter") return api.spans.keydown(event, key)
          event.preventDefault()
          api.open(key)
          return true
        },
      },
      bind: (el, { api, key }) => api.spans.bindSpan(el, key),
    }),
    /** The edge of a bar that resizes it: `edge` is `start` or `end`, and `value` is unique, like `a-start`. */
    handle: slot<{ value: string; edge: string }>({
      props: { value: "string", edge: "string" },
      attrs: (_state, { props }) => ({ "data-span-edge": props.edge }),
    }),
  }),
  agent: { actions: ["setDates", "remove", "open"] },
})
