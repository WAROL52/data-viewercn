"use client"

/**
 * The markers of the scale: each says what it marks, and a click scrolls down to its item. One tab
 * stop for them all, the arrows going between them.
 */

import { createPopoverController, type PopoverController } from "@ui-sdk/react/popover"
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar"
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react"
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { fieldLabel, itemTitle } from "../model/fields.ts"
import { formatDate } from "../model/i18n.ts"
import type { RoadmapMarker } from "../model/roadmap.ts"
import { useViewer } from "./viewer.tsx"

/** One card per marked day, met by its flag from outside. */
export function usePopovers() {
  const [cards] = useState(() => new Map<string, PopoverController>())
  return {
    of: (date: string): PopoverController => {
      const card = cards.get(date) ?? createPopoverController()
      cards.set(date, card)
      return card
    },
    /** A card kept open by a press gives way to the next one. */
    closeOthers: (date: string) => {
      for (const [other, card] of cards) if (other !== date) card.close()
    },
  }
}

/** A marked day: what each date field marks on it. */
export type MarkedDay = { date: string; left: number; marks: RoadmapMarker[] }

/** One flag and one line per day, whatever the fields: on top of one another, one would hide. */
export function markedDays(markers: RoadmapMarker[]): MarkedDay[] {
  const days = new Map<string, MarkedDay>()
  for (const marker of markers) {
    const { date, left } = marker
    const day = days.get(date) ?? { date, left, marks: [] }
    day.marks.push(marker)
    days.set(date, day)
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** The items of a day, each once whatever the fields that mark it. */
const itemsOf = (day: MarkedDay): string[] => [
  ...new Set(day.marks.flatMap((mark) => mark.items.map((item) => String(item.id)))),
]

/** Lights a row up for a moment; its styles drop the mark when they are done. */
export function flash(row: HTMLElement): void {
  row.removeAttribute("data-found")
  // Read, so a row lit again starts over.
  void row.offsetWidth
  row.setAttribute("data-found", "")
  row.addEventListener("animationend", () => row.removeAttribute("data-found"), { once: true })
}

/** The timeline rests once it has not moved for this long, in milliseconds. */
const REST = 200

/** Calls back once the timeline is where it was going, or at once if it was there already. */
function onceAtRest(chart: Element, done: () => void): void {
  const arrive = () => {
    chart.removeEventListener("scroll", moved)
    done()
  }
  let wait = setTimeout(arrive, REST)
  const moved = () => {
    clearTimeout(wait)
    wait = setTimeout(arrive, REST)
  }
  chart.addEventListener("scroll", moved)
}

/** Which way a row is from what shows of the timeline. */
export type Place = "above" | "below" | "shown"

/** The rows by item, to go to one: `row` is each row's ref. A folded group is opened first. */
export function useReveal({
  show,
  folded,
  unfold,
  loaded,
  mount,
  beyond,
  count,
  more,
}: {
  /** Asks for the row of an item to be rendered: only those in view are. */
  mount: (id: string) => void
  /** Where an item whose row is not rendered is. */
  beyond: (id: string) => Place
  show: (row: HTMLElement) => void
  folded: (id: string) => boolean
  unfold: (id: string) => void
  /** Whether the item is among those there, when they come a page at a time. */
  loaded: (id: string) => boolean
  /** How many are there. */
  count: number
  /** Asks for the next page, when one can be. */
  more: (() => void) | undefined
}) {
  const rows = useRef(new Map<string, HTMLElement>())
  /** The item waiting for its row: for its group to open, or for its page. */
  const goal = useRef<{ id: string; arrived: () => void } | null>(null)
  const [sought, setSought] = useState<string>()
  const missing = sought !== undefined && !loaded(sought)
  // Page after page, until the one holding it.
  // Also after each page: a fast one arrives without a render that says it was on its way.
  useEffect(() => {
    if (missing && count) more?.()
  }, [missing, more, count])
  const go = (row: HTMLElement, arrived: () => void) => {
    flash(row)
    onceAtRest(row.closest("[data-slot=roadmap]") as Element, arrived)
    show(row)
  }
  return {
    row: (id: string) => (node: HTMLDivElement) => {
      rows.current.set(id, node)
      if (goal.current?.id === id) {
        const { arrived } = goal.current
        goal.current = null
        setSought(undefined)
        go(node, arrived)
      }
      return () => void rows.current.delete(id)
    },
    /** Goes to an item's row, and says when it is there. */
    reveal: (id: string, arrived: () => void) => {
      const row = rows.current.get(id)
      if (row && !folded(id)) return go(row, arrived)
      goal.current = { id, arrived }
      setSought(id)
      if (folded(id)) unfold(id)
      else mount(id)
    },
    /** Where an item's row is now; one folded away has no place. */
    place: (id: string): Place => {
      const row = rows.current.get(id)
      if (!row) {
        if (folded(id)) return "shown"
        // Pages come in order: what is still to come is further down.
        return loaded(id) ? beyond(id) : "below"
      }
      const chart = row.closest("[data-slot=roadmap]") as HTMLElement
      const view = chart.getBoundingClientRect()
      const box = row.getBoundingClientRect()
      // The scale covers the top of the window.
      const head = chart.querySelector(".dv-gantt-head") as HTMLElement
      if (box.bottom <= view.top + head.offsetHeight) return "above"
      return box.top >= view.bottom ? "below" : "shown"
    },
  }
}

/** The lines of the marked days, to light the one that is pointed. */
export function useLines() {
  const lines = useRef(new Map<string, HTMLElement>())
  return {
    line: (date: string) => (node: HTMLElement) => {
      lines.current.set(date, node)
      return () => void lines.current.delete(date)
    },
    /** One line is lit at a time: the last one pointed, focused or opened. */
    light: (date: string, on: boolean) => {
      if (on) for (const line of lines.current.values()) line.removeAttribute("data-hot")
      lines.current.get(date)?.toggleAttribute("data-hot", on)
    },
  }
}

/** A field and a day, as they name a mark. */
function useWhen(): (mark: RoadmapMarker) => string {
  const { fields, locale } = useViewer()
  return (mark) => `${fieldLabel(mark.field, fields[mark.field])}, ${formatDate(mark.date, locale)}`
}

export function MarkerFlags({
  days,
  cards,
  light,
  reveal,
}: {
  days: MarkedDay[]
  cards: ReturnType<typeof usePopovers>
  light: (date: string, on: boolean) => void
  reveal: (id: string, arrived: () => void) => void
}): ReactNode {
  const { fields, t } = useViewer()
  const when = useWhen()
  if (days.length === 0) return null
  return (
    <Toolbar className="dv-gantt-flags" aria-label={t("roadmap.markers")}>
      {days.map((day) => {
        const ids = itemsOf(day)
        const { date } = day
        const controller = cards.of(date)
        return (
          <ToolbarButton
            key={date}
            render={
              <PopoverTrigger
                controller={controller}
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="dv-gantt-flag h-5 w-3.5 hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent"
                    style={{ insetInlineStart: `${day.left}%` }}
                    aria-label={day.marks
                      .map(
                        (mark) =>
                          `${when(mark)}: ${mark.items.map((i) => itemTitle(i, fields)).join(", ")}`,
                      )
                      .join("; ")}
                    onPointerEnter={() => light(date, true)}
                    // The line stays lit while the card is there.
                    onPointerLeave={() => light(date, controller.isOpen())}
                    // Focus given back after a click lights nothing: only the keyboard's does.
                    onFocus={(event) => light(date, event.currentTarget.matches(":focus-visible"))}
                    onBlur={() => light(date, controller.isOpen())}
                    {...(ids.length === 1
                      ? { onClick: () => reveal(ids[0] as string, () => controller.close()) }
                      : {})}
                  >
                    <span className="dv-gantt-count">{ids.length}</span>
                  </Button>
                }
              />
            }
          />
        )
      })}
    </Toolbar>
  )
}

/** What a day marks, each item a way to its row, with an arrow to say which way that is. */
function MarkerCard({
  day,
  cards,
  light,
  reveal,
  place,
}: {
  day: MarkedDay
  cards: ReturnType<typeof usePopovers>
  light: (date: string, on: boolean) => void
  reveal: (id: string, arrived: () => void) => void
  place: (id: string) => Place
}): ReactNode {
  const { fields, locale, t } = useViewer()
  const ids = itemsOf(day)
  const controller = cards.of(day.date)
  const [places, setPlaces] = useState<Record<string, Place>>({})
  return (
    <Popover
      controller={controller}
      openOnHover
      delay={80}
      closeDelay={200}
      onOpenChange={(open, details) => {
        // The one item of a day is gone to by a press, which leaves its card as it is.
        if (ids.length === 1 && details.reason === "trigger-press" && controller.isOpen())
          return details.cancel()
        if (open) cards.closeOthers(day.date)
        light(day.date, open)
        if (open) setPlaces(Object.fromEntries(ids.map((id) => [id, place(id)])))
      }}
    >
      <PopoverContent className="max-h-72 w-72 gap-1 overflow-y-auto" initialFocus="auto">
        <PopoverTitle className="px-2 text-sm">{formatDate(day.date, locale)}</PopoverTitle>
        {day.marks.map((mark) => (
          <Fragment key={mark.field}>
            <span className="px-2 text-muted-foreground text-xs">
              {fieldLabel(mark.field, fields[mark.field])}
            </span>
            {mark.items.map((item) => {
              const id = String(item.id)
              const title = itemTitle(item, fields)
              const where = places[id] ?? "shown"
              const Arrow = where === "above" ? ArrowUpIcon : ArrowDownIcon
              return (
                <Button
                  key={id}
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between gap-2 font-normal"
                  aria-label={where === "shown" ? title : `${title}, ${t(`roadmap.${where}`)}`}
                  onClick={() => reveal(id, () => controller.close())}
                >
                  <span className="truncate">{title}</span>
                  {where === "shown" ? null : <Arrow aria-hidden="true" />}
                </Button>
              )
            })}
          </Fragment>
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** The cards of the marked days, outside the roadmap so their keys don't move its bars. */
export function MarkerCards({
  days,
  ...rest
}: Omit<Parameters<typeof MarkerCard>[0], "day"> & { days: MarkedDay[] }): ReactNode {
  return days.map((day) => <MarkerCard key={day.date} day={day} {...rest} />)
}
