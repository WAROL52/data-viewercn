"use client"
/** Roadmap layout (Q19): bars on a time scale, drag to move or resize, keyboard too. */
import { type KeyboardEvent, type PointerEvent, type ReactElement, useRef } from "react"
import { fieldLabel } from "../core/fields.ts"
import { formatDate, type MessageKey } from "../core/i18n.ts"
import {
  buildRoadmap,
  dateFieldKeys,
  type RoadmapBar,
  type RoadmapDrag,
  roadmapPatch,
} from "../core/roadmap.ts"
import { ZOOMS } from "../core/state.ts"
import { CellValue, h, ItemLink, StateForm, StateLink, useViewer } from "./core.ts"

const spanDays = (start: string, end: string): number =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1

export function RoadmapView(): ReactElement {
  const ctx = useViewer()
  const { state, fields, result, t } = ctx
  const track = useRef<HTMLDivElement>(null)
  const roadmap = buildRoadmap(result.items, fields, state, ctx.today)
  const titleKey = Object.keys(fields)[0] as string
  const days = spanDays(roadmap.rangeStart, roadmap.rangeEnd)
  const commit = (bar: RoadmapBar, drag: RoadmapDrag, by: number): void => {
    if (by !== 0) ctx.commit(bar.item, roadmapPatch(roadmap, bar, drag, by))
  }
  const startDrag =
    (bar: RoadmapBar, drag: RoadmapDrag) =>
    (e: PointerEvent): void => {
      if (!ctx.editable) return
      e.stopPropagation()
      const x0 = e.clientX
      const width = track.current?.getBoundingClientRect().width || 1
      const up = (ev: globalThis.PointerEvent | MouseEvent): void => {
        document.removeEventListener("pointerup", up)
        commit(bar, drag, Math.round(((ev.clientX - x0) / width) * days))
      }
      document.addEventListener("pointerup", up)
    }
  const keys =
    (bar: RoadmapBar) =>
    (e: KeyboardEvent): void => {
      if (!ctx.editable || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return
      e.preventDefault()
      commit(bar, e.shiftKey ? "end" : "move", e.key === "ArrowLeft" ? -1 : 1)
    }
  const dates = dateFieldKeys(fields)
  const bar = (b: RoadmapBar): ReactElement =>
    h(
      "div",
      {
        key: String(b.item.id),
        className: "dv-bar",
        role: "group",
        tabIndex: 0,
        "data-id": String(b.item.id),
        style: { left: `${b.left}%`, width: `${b.width}%` },
        onPointerDown: startDrag(b, "move"),
        onKeyDown: keys(b),
        title: `${formatDate(b.start, ctx.locale)} → ${formatDate(b.end, ctx.locale)}`,
      },
      ctx.editable
        ? h("span", {
            className: "dv-handle dv-handle-start",
            onPointerDown: startDrag(b, "start"),
          })
        : null,
      ctx.renderers.bar
        ? ctx.renderers.bar(b.item, ctx)
        : h(ItemLink, { item: b.item }, h(CellValue, { field: titleKey, item: b.item })),
      ctx.editable
        ? h("span", { className: "dv-handle dv-handle-end", onPointerDown: startDrag(b, "end") })
        : null,
    )
  return h(
    "div",
    { className: "dv-roadmap" },
    h(
      "div",
      { className: "dv-roadmap-bar" },
      h(
        "nav",
        { "aria-label": t("roadmap.zoom") },
        ...ZOOMS.map((z) =>
          h(
            StateLink,
            { key: z, next: { ...state, zoom: z }, current: state.zoom === z },
            t(`zoom.${z}` as MessageKey),
          ),
        ),
      ),
      dates.length > 1
        ? h(
            StateForm,
            { owned: ["start", "end"], live: true },
            ...(["start", "end"] as const).map((k) =>
              h(
                "label",
                { key: k },
                t(`roadmap.${k}` as MessageKey),
                h(
                  "select",
                  { name: k, defaultValue: k === "start" ? roadmap.startKey : roadmap.endKey },
                  ...dates.map((d) => h("option", { key: d, value: d }, fieldLabel(d, fields[d]))),
                ),
              ),
            ),
            h("button", { type: "submit" }, t("common.apply")),
          )
        : null,
    ),
    h(
      "div",
      { className: "dv-track", ref: track },
      h(
        "div",
        { className: "dv-ticks" },
        ...roadmap.ticks.map((tick) =>
          h(
            "span",
            { key: tick.date, className: "dv-tick", style: { left: `${tick.left}%` } },
            formatDate(tick.date, ctx.locale),
          ),
        ),
      ),
      roadmap.today === null
        ? null
        : h("div", {
            className: "dv-today",
            style: { left: `${roadmap.today}%` },
            title: t("roadmap.today"),
          }),
      ...roadmap.rows.map((row) =>
        h(
          "div",
          { key: row.key, className: "dv-roadmap-row" },
          state.group ? h("h4", null, row.label || t("common.noValue")) : null,
          h("div", { className: "dv-bars" }, ...row.bars.map(bar)),
        ),
      ),
    ),
    roadmap.unscheduled.length
      ? h(
          "aside",
          { className: "dv-unscheduled" },
          h("h4", null, t("roadmap.unscheduled")),
          h(
            "ul",
            null,
            ...roadmap.unscheduled.map((i) =>
              h(
                "li",
                { key: String(i.id) },
                h(ItemLink, { item: i }, h(CellValue, { field: titleKey, item: i })),
              ),
            ),
          ),
        )
      : null,
  )
}
