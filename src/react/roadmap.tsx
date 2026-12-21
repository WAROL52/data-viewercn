"use client"

/** Roadmap layout (Q19): items listed beside their bars on a scrolling time scale. */

import { createParts } from "@ui-sdk/react/primitive"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpDownIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  type LucideIcon,
  MapPinIcon,
  PlusIcon,
  ZoomInIcon,
} from "lucide-react"
import { Fragment, type ReactNode, useCallback, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { type RoadmapSpan, roadmap } from "../core/roadmap/roadmap.ts"
import { openSpan, readCalendar } from "../model/calendar.ts"
import { aggregate } from "../model/engine.ts"
import { fieldLabel, type Item, itemTitle, valueKey } from "../model/fields.ts"
import { formatDate } from "../model/i18n.ts"
import { dateFormat } from "../model/intl.ts"
import {
  buildRoadmap,
  fromDay,
  type RoadmapEntry,
  type RoadmapRow,
  roadmapScale,
  spanItemPatch,
  spanPatch,
  toDay,
} from "../model/roadmap.ts"
import type { Zoom } from "../model/state.ts"
import { groupSpread, sharesOf } from "../model/table.ts"
import { CalendarEditor, CalendarList, DAY_KIND } from "./calendar-editor.tsx"
import { GroupLine } from "./group-line.tsx"
import {
  flash,
  MarkerCards,
  MarkerFlags,
  markedDays,
  useLines,
  usePopovers,
  useReveal,
} from "./roadmap-markers.tsx"
import { DateItems, MarkerItems, SortItems, ZoomItems } from "./roadmap-menus.tsx"
import { useTimeline, useView } from "./roadmap-scroll.ts"
import { RowMenu } from "./row-menu.tsx"
import { useMenus } from "./use-menus.ts"
import { useVirtualRows, type VirtualRow } from "./use-virtual-rows.ts"
import { useWhenSeen } from "./use-when-seen.ts"
import { useViewer } from "./viewer.tsx"

const parts = createParts(roadmap, {
  root: "div",
  track: "div",
  bar: "div",
  handle: "span",
})

/** Pixels a day takes at each zoom. */
const DAY_WIDTH: Record<Zoom, number> = { day: 120, week: 56, month: 40, quarter: 12, year: 3.5 }

/** How far before and after what shows the scale is drawn, in pixels. */
const AROUND = 1600

const PERIOD: Record<Zoom, Intl.DateTimeFormatOptions> = {
  day: { month: "long", year: "numeric" },
  week: { month: "long", year: "numeric" },
  month: { month: "long", year: "numeric" },
  quarter: { month: "long", year: "numeric" },
  year: { year: "numeric" },
}

/** A button of the bar over the timeline that opens a menu. */
function Choice({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
}): ReactNode {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
        <Icon data-icon="inline-start" aria-hidden="true" />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 w-56 overflow-y-auto">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Where a press on an empty row would put its item, following the pointer. */
function AddGhost({
  min,
  days,
  mark,
}: {
  min: number
  days: number
  mark: ReturnType<typeof readCalendar>
}): ReactNode {
  const { locale, t } = useViewer()
  const [day, setDay] = useState<number | null>(null)
  const ref = useCallback(
    (node: HTMLElement | null) => {
      const track = node?.parentElement as HTMLElement
      const move = (event: PointerEvent) => {
        const box = track.getBoundingClientRect()
        setDay(Math.floor(((event.clientX - box.left) / box.width) * days))
      }
      const leave = () => setDay(null)
      track.addEventListener("pointermove", move)
      track.addEventListener("pointerleave", leave)
      return () => {
        track.removeEventListener("pointermove", move)
        track.removeEventListener("pointerleave", leave)
      }
    },
    [days],
  )
  const closed = day !== null && mark(min + day)?.kind === "disabled"
  return (
    <span
      ref={ref}
      data-slot="dv-ghost"
      data-closed={closed ? "" : undefined}
      hidden={day === null}
      style={{ insetInlineStart: `${((day ?? 0) / days) * 100}%`, width: `${100 / days}%` }}
    >
      <PlusIcon aria-hidden="true" />
      <span>
        {day === null
          ? ""
          : t(closed ? "calendar.unavailable" : "roadmap.add", {
              date: formatDate(fromDay(min + day), locale),
            })}
      </span>
    </span>
  )
}

type Timeline = ReturnType<typeof useTimeline>

/** The arrow to a bar that is before or after what shows. */
function Reach({
  title,
  from,
  to,
  timeline,
}: {
  title: string
  from: number
  to: number
  timeline: Timeline
}): ReactNode {
  const { t } = useViewer()
  const off = useView(timeline, (view) =>
    to <= view.from ? "before" : from >= view.to ? "after" : null,
  )
  if (off === null) return null
  const Arrow = off === "before" ? ArrowLeftIcon : ArrowRightIcon
  return (
    <Button
      variant="outline"
      size="icon-xs"
      aria-label={t("roadmap.show", { title })}
      onClick={(event) => {
        // The row says which bar this led to; its styles point it out, then drop the mark.
        flash(event.currentTarget.closest(".dv-gantt-row") as HTMLElement)
        timeline.goTo(from)
      }}
    >
      <Arrow aria-hidden="true" />
    </Button>
  )
}

type Scale = { model: ReturnType<typeof buildRoadmap>; width: number; timeline: Timeline }

/**
 * Years of days are thousands of elements: the scale draws those near what shows, or near today
 * until it has been measured.
 */
function useNearTicks({ model, width, timeline }: Scale) {
  const view = useView(timeline, (v) => v)
  const measured = Number.isFinite(view.to)
  const from = measured ? view.from : (model.today / 100) * width
  const to = measured ? view.to : from
  return model.ticks.filter((tick) => {
    const x = (tick.left / 100) * width
    return x >= from - AROUND && x <= to + AROUND
  })
}

/** The days, weeks or months under the periods. */
function Ticks(scale: Scale): ReactNode {
  const { state, locale, today } = useViewer()
  const format = dateFormat(locale, {
    ...(state.zoom === "year" ? { month: "short" } : { day: "numeric" }),
    timeZone: "UTC",
  })
  return useNearTicks(scale).map((tick) => (
    <span
      key={tick.date}
      className="dv-gantt-tick"
      data-today={tick.date === today ? "" : undefined}
      style={{ insetInlineStart: `${tick.left}%` }}
    >
      {format.format(Date.parse(tick.date))}
    </span>
  ))
}

/** The marked days near what shows. */
function useNearDays(scale: Scale & { min: number; mark: ReturnType<typeof readCalendar> }) {
  const { model, width, min, mark } = scale
  const view = useView(scale.timeline, (v) => v)
  const measured = Number.isFinite(view.to)
  const from = measured ? view.from : (model.today / 100) * width
  const to = measured ? view.to : from
  const day = width / model.days
  const first = Math.max(0, Math.floor((from - AROUND) / day))
  const last = Math.min(model.days, Math.ceil((to + AROUND) / day))
  return Array.from({ length: last - first }, (_, i) => first + i).flatMap((at) => {
    const found = mark(min + at)
    const style = {
      insetInlineStart: `${(at / model.days) * 100}%`,
      width: `${100 / model.days}%`,
    }
    return found ? [{ ...found, date: fromDay(min + at), style }] : []
  })
}

/** The fill of the marked days, on the scale with their names or down the timeline. */
function Days({
  named = false,
  ...scale
}: Parameters<typeof useNearDays>[0] & { named?: boolean }): ReactNode {
  const { locale, t } = useViewer()
  return useNearDays(scale).map((day) => (
    <i
      key={day.date}
      className="dv-gantt-day"
      data-day={day.kind}
      style={day.style}
      title={
        named
          ? [`${t(DAY_KIND[day.kind])}, ${formatDate(day.date, locale)}`, day.labels.join(", ")]
              .filter(Boolean)
              .join(": ")
          : undefined
      }
    />
  ))
}

/** The lines down the timeline: a week apart when the scale is in days. */
function Weeks(scale: Scale): ReactNode {
  const { state } = useViewer()
  const every = state.zoom === "quarter" || state.zoom === "year"
  return useNearTicks(scale)
    .filter((tick) => every || new Date(tick.date).getUTCDay() === 1)
    .map((tick) => <i key={tick.date} style={{ insetInlineStart: `${tick.left}%` }} />)
}

/** The heights of a row and of a group name, under the two lines of the scale. */
const ROWS = { first: 30, item: 36, group: 41, head: 66 }

export function RoadmapView(): ReactNode {
  const { fields, state, result, t, locale, today, api, commit, editable, calendar, pages } =
    useViewer()
  const mark = useMemo(() => readCalendar(calendar ?? []), [calendar])
  const closedDay = (at: number): boolean => mark(at)?.kind === "disabled"
  const model = useMemo(
    () => buildRoadmap(result.items, fields, state, today, result),
    [result, fields, state, today],
  )
  const scale = useMemo(() => roadmapScale(model), [model])
  const byId = useMemo(() => new Map(result.items.map((i) => [String(i.id), i])), [result.items])
  const spans = useMemo<RoadmapSpan[]>(
    () => scale.spans.map((s) => ({ ...s, title: itemTitle(byId.get(s.id) as Item, fields) })),
    [scale, byId, fields],
  )
  /**
   * The group of every item, to say where a bar carried to another row goes; also of the marked
   * ones whose rows are still to come.
   */
  const groupOf = useMemo(() => {
    const grouped = state.group as string
    const marked = model.markers.flatMap((marker) =>
      marker.items.map(
        (i) => [String(i.id), valueKey(fields[grouped], i[grouped])] as [string, string],
      ),
    )
    const rows = model.rows.flatMap((r) =>
      r.entries.map((e) => [String(e.item.id), r.key] as [string, string]),
    )
    return new Map([...marked, ...rows])
  }, [model, fields, state.group])
  const closed = new Set(state.group ? (state.closed ?? []) : [])
  const barsOf = useMemo(() => {
    const byTrack = new Map<string, RoadmapSpan[]>()
    for (const span of spans) byTrack.set(span.track, [...(byTrack.get(span.track) ?? []), span])
    return byTrack
  }, [spans])
  // The names of the groups and the rows of the open ones, as they follow each other.
  const entries: VirtualRow[] = model.rows.flatMap((row) => [
    ...(state.group ? [{ kind: "group", key: row.key } as const] : []),
    ...(closed.has(row.key)
      ? []
      : row.entries.map((e) => ({ kind: "item", id: String(e.item.id) }) as const)),
  ])
  const indexOf = new Map(
    entries.map((e, index) => [e.kind === "group" ? `g-${e.key}` : e.id, index]),
  )
  /** The row being gone to, which is rendered wherever it is. */
  const sought = useRef<string>(undefined)
  const virtual = useVirtualRows(entries, { ...ROWS, wanted: () => [sought.current] })
  const gaps = new Map(virtual.shown.map(({ index, gap }) => [index, gap]))
  const shownIds = virtual.shown.flatMap(({ index }) => {
    const entry = entries[index]
    return entry?.kind === "item" ? [entry.id] : []
  })
  const menuOf = useMenus()
  const corner = useRef<HTMLDivElement>(null)
  const side = useCallback(() => corner.current, [])
  const dayWidth = DAY_WIDTH[state.zoom]
  const width = model.days * dayWidth
  const timeline = useTimeline({ today: (model.today / 100) * width, width, side })
  const scroller = useCallback(
    (node: HTMLElement | null) => {
      timeline.ref(node)
      // React calls a ref that returns its cleanup with an element only.
      const disconnect = virtual.scroller(node as HTMLElement)
      return () => {
        disconnect()
        timeline.ref(null)
      }
    },
    [virtual.scroller, timeline.ref],
  )
  const canEdit = editable && (model.startKey ?? model.endKey) !== undefined
  const day = (iso: string): string => formatDate(iso, locale)
  const part = (iso: string, options: Intl.DateTimeFormatOptions): string =>
    dateFormat(locale, { ...options, timeZone: "UTC" }).format(Date.parse(iso))
  const sideWidth = state.showDates ? "32rem" : "22rem"
  const sorted = state.sort.map((s) => fieldLabel(s.field, fields[s.field])).join(", ")

  const lines = useLines()
  const marked = useMemo(() => markedDays(model.markers), [model])
  const markerCard = usePopovers()
  // Near the end of the rows there are, the next page is asked for.
  const waiting = !pages || pages.loading || pages.error !== undefined
  const end = useWhenSeen(waiting, pages?.loadMore as () => void)
  const {
    row: rowRef,
    reveal,
    place,
  } = useReveal({
    show: timeline.showRow,
    folded: (id) => closed.has(groupOf.get(id) as string),
    unfold: (id) => void api.setClosed([...closed].filter((key) => key !== groupOf.get(id))),
    loaded: (id) => byId.has(id),
    mount: (id) => {
      sought.current = id
      virtual.refresh()
    },
    beyond: (id) =>
      (indexOf.get(id) as number) < (virtual.shown[0] as { index: number }).index
        ? "above"
        : "below",
    count: byId.size,
    more: !waiting && pages.hasMore ? pages.loadMore : undefined,
  })

  /** Carries an item to the group before or after its own. */
  const shift = (id: string, step: number): void => {
    const at = model.rows.findIndex((r) => r.key === groupOf.get(id))
    const to = model.rows[at + step]
    if (!state.group || !to) return
    void commit(byId.get(id) as Item, { [state.group]: to.key === "" ? null : to.key })
  }

  const rowOf = (entry: RoadmapEntry, number: number, index: number): ReactNode => {
    const { item, start, end } = entry
    const id = String(item.id)
    const title = itemTitle(item, fields)
    const from = start ? (toDay(start) - scale.min) * dayWidth : 0
    const to = end ? (toDay(end) + 1 - scale.min) * dayWidth : 0
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: hears which row holds the focus
      <div
        key={id}
        ref={(node) => {
          const forget = rowRef(id)(node as HTMLDivElement)
          virtual.measure(index)(node)
          return () => {
            forget()
            virtual.measure(index)(null)
          }
        }}
        className="dv-gantt-row"
        onFocus={() => virtual.setActive(index)}
      >
        <div className="dv-gantt-side">
          <span className="dv-gantt-number">{number}</span>
          <Button
            variant="ghost"
            size="xs"
            title={title}
            className={`min-w-0 flex-1 justify-start text-sm font-normal hover:underline ${
              state.fullTitles ? "h-auto text-start wrap-anywhere whitespace-normal" : ""
            }`}
            onClick={() => api.openItem(id)}
          >
            <span className={state.fullTitles ? undefined : "truncate"}>{title}</span>
          </Button>
          {state.showDates && start ? (
            <span className="dv-gantt-dates">
              {start === end ? day(start) : `${day(start)} – ${day(end as string)}`}
            </span>
          ) : null}
          {/* A place of its own, so titles don't shift when an arrow comes or goes. */}
          <span className="dv-gantt-act">
            {start ? <Reach title={title} from={from} to={to} timeline={timeline} /> : null}
            {start || !canEdit ? null : (
              <Button
                variant="outline"
                size="icon-xs"
                aria-label={t("roadmap.schedule", { title })}
                onClick={() => {
                  // Today, or the first open day after it.
                  const at = toDay(today)
                  const open = openSpan(
                    { start: at, end: at + 1 },
                    { start: at - 1, end: at },
                    closedDay,
                  )
                  if (!open) return
                  void commit(item, spanPatch(model, open))
                  timeline.goToToday()
                }}
              >
                <PlusIcon aria-hidden="true" />
              </Button>
            )}
          </span>
          <DropdownMenuTrigger
            controller={menuOf(id)}
            aria-label={t("table.actions", { item: id })}
            render={<Button variant="ghost" size="icon-xs" />}
          >
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
        </div>
        <parts.Track value={id}>
          {(barsOf.get(id) ?? []).map((span) => (
            <parts.Bar key={span.id} value={span.id}>
              <parts.Handle value={`${span.id}-start`} edge="start" />
              <span>{span.title}</span>
              <parts.Handle value={`${span.id}-end`} edge="end" />
            </parts.Bar>
          ))}
          {start || !canEdit ? null : <AddGhost min={scale.min} days={model.days} mark={mark} />}
        </parts.Track>
      </div>
    )
  }

  let number = 0
  const group = (row: RoadmapRow): ReactNode => {
    const items = row.entries.map((e) => e.item)
    // A server counted the whole group, of which some rows may still be to come.
    const served = result.groups?.find((g) => g.key === row.key)
    const count = served?.count ?? items.length
    const first = number + 1
    number += count
    const open = !closed.has(row.key)
    const at = state.group ? (indexOf.get(`g-${row.key}`) as number) : -1
    /** The rows in view, each after the space the ones left out before it would take. */
    const rows = () =>
      row.entries.map((entry, index) => {
        const place = at + 1 + index
        const gap = gaps.get(place)
        if (gap === undefined) return null
        return (
          <Fragment key={String(entry.item.id)}>
            {gap > 0 ? <div aria-hidden="true" data-slot="dv-gap" style={{ height: gap }} /> : null}
            {rowOf(entry, first + index, place)}
          </Fragment>
        )
      })
    // What is left out after the last row of a group is said before the next name, or at the end.
    const after = () => {
      const next = state.group ? at + 1 + (open ? row.entries.length : 0) : entries.length
      const height = next < entries.length ? (gaps.get(next) ?? 0) : virtual.rest
      return height > 0 ? <div aria-hidden="true" data-slot="dv-gap" style={{ height }} /> : null
    }
    if (!state.group)
      return (
        <div key={row.key}>
          {rows()}
          {after()}
        </div>
      )
    const color = fields[state.group]?.options?.find((o) => o.value === row.key)?.color
    return (
      <Collapsible
        key={row.key}
        className="dv-lane"
        open={open}
        onOpenChange={(next) => {
          const others = [...closed].filter((k) => k !== row.key)
          void api.setClosed(next ? others : [...others, row.key])
        }}
      >
        <h3 className="dv-lane-head" ref={virtual.measure(at)}>
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                className="h-auto w-full justify-start rounded-none p-0 font-semibold whitespace-normal"
              />
            }
          >
            <GroupLine
              color={color}
              label={row.label}
              count={count}
              aggregate={served ? served.aggregate : aggregate(items, state.aggregate, fields)}
              spread={
                served?.spread
                  ? sharesOf(fields, served.spread)
                  : groupSpread(items, fields, state.group)
              }
            />
          </CollapsibleTrigger>
        </h3>
        <CollapsibleContent>
          {open ? rows() : null}
          {after()}
        </CollapsibleContent>
      </Collapsible>
    )
  }

  return (
    <div className="dv-roadmap">
      <div className="dv-roadmap-bar">
        <Choice icon={MapPinIcon} label={t("roadmap.markers")}>
          <MarkerItems />
        </Choice>
        <Choice icon={ArrowUpDownIcon} label={sorted || t("roadmap.sort")}>
          <SortItems />
        </Choice>
        <Choice icon={CalendarIcon} label={t("roadmap.dates")}>
          <DateItems />
        </Choice>
        <Choice icon={ZoomInIcon} label={t(`zoom.${state.zoom}`)}>
          <ZoomItems />
        </Choice>
        <CalendarEditor />
        <Button variant="ghost" size="sm" onClick={timeline.goToToday}>
          {t("roadmap.today")}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("roadmap.earlier")}
          onClick={() => timeline.page(-1)}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("roadmap.later")}
          onClick={() => timeline.page(1)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <parts.Root
        spans={spans}
        min={scale.min}
        max={scale.max}
        tracks={scale.tracks}
        label={t("layout.roadmap")}
        readOnly={!canEdit}
        onOpen={(id) => api.openItem(id)}
        onShift={shift}
        size={1}
        create={(span) =>
          !canEdit || closedDay(span.start) || spans.some((s) => s.id === span.track)
            ? null
            : { ...span, id: span.track, title: itemTitle(byId.get(span.track) as Item, fields) }
        }
        describe={(span) =>
          `${span.title}, ${day(fromDay(span.start))} – ${day(fromDay(span.end - 1))}`
        }
        onSpansChange={(next, details) => {
          const item = byId.get(details.id) as Item
          const span = next.find((s) => s.id === details.id)
          const had = spans.find((s) => s.id === details.id)
          const open = span && openSpan(span, had, closedDay)
          if (open === null) return
          // A bar dropped on another row takes that row's group.
          const moved = span && { ...span, ...open, track: groupOf.get(span.track) as string }
          void commit(item, spanItemPatch(model, fields, item, moved, state.group))
        }}
        className="dv-gantt"
        data-wrap={state.fullTitles || undefined}
        ref={scroller}
        style={{ "--dv-width": `${width}px`, "--dv-side": sideWidth } as object}
      >
        <div className="dv-gantt-head">
          <div className="dv-gantt-corner" ref={corner}>
            {t("common.items", { n: result.total })}
          </div>
          <div className="dv-gantt-axis">
            <div className="dv-gantt-scale" aria-hidden="true">
              {model.periods.map((period, index) => (
                <span
                  key={period.date}
                  className="dv-gantt-period"
                  style={{
                    insetInlineStart: `${period.left}%`,
                    width: `${(model.periods[index + 1]?.left ?? 100) - period.left}%`,
                  }}
                >
                  <span>{part(period.date, PERIOD[state.zoom])}</span>
                </span>
              ))}
              <Days
                named
                model={model}
                width={width}
                timeline={timeline}
                min={scale.min}
                mark={mark}
              />
              <Ticks model={model} width={width} timeline={timeline} />
            </div>
            <MarkerFlags days={marked} cards={markerCard} light={lines.light} reveal={reveal} />
          </div>
        </div>
        <div className="dv-gantt-body">
          <div className="dv-gantt-lines" aria-hidden="true">
            <Days model={model} width={width} timeline={timeline} min={scale.min} mark={mark} />
            <Weeks model={model} width={width} timeline={timeline} />
            {marked.map((day) => (
              <i
                key={day.date}
                ref={lines.line(day.date)}
                className="dv-gantt-marker"
                style={{ insetInlineStart: `${day.left}%` }}
              />
            ))}
            <i className="dv-today" style={{ insetInlineStart: `${model.today}%` }} />
          </div>
          {model.rows.map(group)}
          {pages?.hasMore ? <div ref={end} data-slot="dv-gantt-more" /> : null}
        </div>
      </parts.Root>
      <CalendarList />
      <MarkerCards
        days={marked}
        cards={markerCard}
        light={lines.light}
        reveal={reveal}
        place={place}
      />
      {/* Outside the roadmap, so the keys pressed in a menu don't move its bars. */}
      {shownIds.map((id) => (
        <RowMenu key={id} item={byId.get(id) as Item} controller={menuOf(id)} />
      ))}
    </div>
  )
}
