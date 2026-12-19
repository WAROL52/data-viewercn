/** Roadmap interaction (Q19) as a ui-sdk primitive: bars on tracks, moved and resized by pointer, keyboard or agent. */
import {
  createChange,
  createSpans,
  definePrimitive,
  type Span,
  type SpansDraft,
} from "@ui-sdk/core"

export interface RoadmapSpan extends Span {
  title: string
}

export interface RoadmapOptions {
  spans?: RoadmapSpan[]
  defaultSpans?: RoadmapSpan[]
  /** First and last day of the scale, as day numbers. */
  min?: number
  max?: number
  onSpansChange?: (
    spans: RoadmapSpan[],
    details: { id?: string; action?: string; reason: string },
  ) => void
}

export const roadmapPrimitive = definePrimitive({
  name: "roadmap",
  options: {
    spans: "value",
    defaultSpans: "value",
    min: "number",
    max: "number",
    onSpansChange: "callback",
  },
  controlled: ["spans"],
  state: (options: RoadmapOptions) => ({
    spans: options.spans ?? options.defaultSpans ?? ([] as RoadmapSpan[]),
    draft: null as SpansDraft<RoadmapSpan> | null,
    min: options.min ?? 0,
    max: options.max ?? 0,
  }),
  sync: (options) => ({
    ...(options.spans === undefined ? {} : { spans: options.spans }),
    ...(options.min === undefined ? {} : { min: options.min }),
    ...(options.max === undefined ? {} : { max: options.max }),
  }),
  api: (context) => {
    const change = createChange(context)
    const spans = createSpans<
      { spans: RoadmapSpan[]; draft: SpansDraft<RoadmapSpan> | null; min: number; max: number },
      RoadmapSpan
    >(context, {
      key: "spans",
      draft: "draft",
      set: (value, details) => change("spans", value, details),
      axis: "x",
      min: () => context.store.get().min,
      max: () => context.store.get().max,
      step: () => 1,
      label: (span) => `${span.title}, ${span.track}`,
    })
    return {
      spans,
      /** An agent or a form sets both dates of a bar at once. */
      setDates: (id: string, start: number, end: number): boolean =>
        spans.update(id, { start, end }),
    }
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({ "aria-label": "Roadmap" }) }),
    track: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({ style: "position:relative;touch-action:none;user-select:none" }),
      on: { pointerdown: (event, { api, key }) => api.spans.trackPointerdown(event, key) },
      bind: (el, { api, key }) => api.spans.bindTrack(el, key),
    }),
    bar: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => {
        const span = api.spans.spans(state).find((other) => other.id === key)
        return span
          ? { tabindex: "0", ...api.spans.spanAttrs(state, key), style: api.spans.spanStyle(span) }
          : {}
      },
      on: {
        pointerdown: (event, { api, key }) => api.spans.spanPointerdown(event, key),
        keydown: (event, { api, key }) => api.spans.keydown(event, key),
      },
      bind: (el, { api, key }) => api.spans.bindSpan(el, key),
    }),
  }),
  agent: { actions: ["setDates"] },
})
