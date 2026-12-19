"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { type ReactNode, useMemo } from "react"
/** Roadmap layout (Q19): items as bars on a time scale, moved and resized by pointer, keyboard or agent. */
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { type RoadmapSpan, roadmap } from "../core/roadmap/roadmap.ts"
import { type Item, itemTitle } from "../model/fields.ts"
import { formatDate } from "../model/i18n.ts"
import { buildRoadmap, fromDay, roadmapScale, spanItemPatch } from "../model/roadmap.ts"
import { ZOOMS } from "../model/state.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(roadmap, {
  root: "div",
  track: "div",
  bar: "div",
  handle: "span",
})

export function RoadmapView(): ReactNode {
  const { fields, state, result, t, locale, today, api, commit, editable } = useViewer()
  const model = useMemo(
    () => buildRoadmap(result.items, fields, state, today),
    [result.items, fields, state, today],
  )
  const scale = useMemo(() => roadmapScale(model), [model])
  const titles = useMemo(
    () =>
      new Map(model.rows.flatMap((r) => r.bars.map((b) => [String(b.item.id), b.item] as const))),
    [model],
  )
  const spans = useMemo<RoadmapSpan[]>(
    () => scale.spans.map((s) => ({ ...s, title: itemTitle(titles.get(s.id) as Item, fields) })),
    [scale, titles, fields],
  )
  return (
    <div className="dv-roadmap">
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        deselectable={false}
        aria-label={t("roadmap.zoom")}
        value={[state.zoom]}
        onValueChange={([zoom], details) =>
          void api.setZoom(String(zoom), { event: details.event })
        }
      >
        {ZOOMS.map((zoom) => (
          <ToggleGroupItem key={zoom} value={zoom}>
            {t(`zoom.${zoom}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <parts.Root
        spans={spans}
        min={scale.min}
        max={scale.max}
        tracks={scale.tracks}
        label={t("layout.roadmap")}
        readOnly={!editable || !model.startKey}
        onOpen={(id) => api.openItem(id)}
        describe={(span) =>
          `${span.title}, ${formatDate(fromDay(span.start), locale)} – ${formatDate(fromDay(span.end - 1), locale)}`
        }
        onSpansChange={(next, details) => {
          const item = titles.get(details.id) as Item
          const span = next.find((s) => s.id === details.id)
          void commit(item, spanItemPatch(model, fields, item, span, state.group))
        }}
      >
        <div className="dv-ticks" aria-hidden="true">
          {model.ticks.map((tick) => (
            <span key={tick.date} style={{ insetInlineStart: `${tick.left}%` }}>
              {formatDate(tick.date, locale)}
            </span>
          ))}
        </div>
        {model.rows.map((row) => (
          <div key={row.key} className="dv-roadmap-row">
            {state.group ? (
              <span className="dv-track-label">{row.label || t("common.noValue")}</span>
            ) : null}
            <parts.Track value={row.key}>
              {model.today === null ? null : (
                <i
                  className="dv-today"
                  aria-hidden="true"
                  style={{ insetInlineStart: `${model.today}%` }}
                />
              )}
              {spans
                .filter((s) => s.track === row.key)
                .map((span) => (
                  <parts.Bar key={span.id} value={span.id}>
                    <parts.Handle value={`${span.id}-start`} edge="start" />
                    <span>{span.title}</span>
                    <parts.Handle value={`${span.id}-end`} edge="end" />
                  </parts.Bar>
                ))}
            </parts.Track>
          </div>
        ))}
      </parts.Root>
      {model.unscheduled.length === 0 ? null : (
        <section aria-label={t("roadmap.unscheduled")} className="dv-unscheduled">
          <h3>{t("roadmap.unscheduled")}</h3>
          {model.unscheduled.map((item) => (
            <Button
              variant="ghost"
              size="sm"
              key={String(item.id)}
              onClick={() => api.openItem(String(item.id))}
            >
              {itemTitle(item, fields)}
            </Button>
          ))}
        </section>
      )}
    </div>
  )
}
