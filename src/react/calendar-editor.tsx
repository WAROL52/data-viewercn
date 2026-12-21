"use client"

/** The calendar in words, and the dialog that adds and removes its days. */

import { CalendarCogIcon, Trash2Icon } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  type Calendar,
  type CalendarDay,
  type CalendarForm,
  type DayKind,
  newCalendarDay,
} from "../model/calendar.ts"
import { formatDate } from "../model/i18n.ts"
import { dateFormat } from "../model/intl.ts"
import { fromDay } from "../model/roadmap.ts"
import { useConfirm } from "./confirm.tsx"
import { useViewer } from "./viewer.tsx"

export const DAY_KIND = {
  holiday: "calendar.holiday",
  special: "calendar.special",
  disabled: "calendar.disabled",
} as const

const KINDS: DayKind[] = ["holiday", "special", "disabled"]
const REPEATS = {
  once: "calendar.once",
  yearly: "calendar.yearly",
  weekly: "calendar.weekly",
} as const

/** What an entry is called, and when it falls. */
function useEntryText(): (entry: CalendarDay) => { name: string; when: string } {
  const { locale, t } = useViewer()
  const say = (date: string, options: Intl.DateTimeFormatOptions): string =>
    dateFormat(locale, { ...options, timeZone: "UTC" }).format(Date.parse(date))
  const when = (entry: CalendarDay): string => {
    // The 4th of January 1970 was a Sunday.
    if ("weekday" in entry) return say(fromDay(3 + entry.weekday), { weekday: "long" })
    if (entry.date.length === 5)
      return say(`2000-${entry.date}`, { month: "short", day: "numeric" })
    const first = formatDate(entry.date, locale)
    return entry.until ? `${first} – ${formatDate(entry.until, locale)}` : first
  }
  return (entry) => ({
    name: [t(DAY_KIND[entry.kind]), entry.label].filter(Boolean).join(", "),
    when: when(entry),
  })
}

const keyOf = (entry: CalendarDay): string => JSON.stringify(entry)

/** The calendar as a list, for those who don't see the fills of the roadmap. */
export function CalendarList(): ReactNode {
  const { calendar = [], t } = useViewer()
  const text = useEntryText()
  if (calendar.length === 0) return null
  return (
    <ul className="dv-hidden" aria-label={t("calendar")}>
      {calendar.map((entry) => {
        const { name, when } = text(entry)
        return (
          <li key={keyOf(entry)}>
            {name}: {when}
          </li>
        )
      })}
    </ul>
  )
}

/** The chosen one of a few must be seen at a glance. */
const CHOSEN =
  "aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"

const EMPTY: CalendarForm = { kind: "holiday", label: "", date: "", until: "", repeat: "once" }

function AddDay({ add }: { add: (entry: CalendarDay) => void }): ReactNode {
  const { t } = useViewer()
  const [form, setForm] = useState(EMPTY)
  const [refused, setRefused] = useState(false)
  const id = useId()
  const set = (part: Partial<CalendarForm>): void => setForm((was) => ({ ...was, ...part }))
  return (
    <form
      noValidate
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const entry = newCalendarDay(form)
        setRefused(entry === null)
        if (!entry) return
        add(entry)
        // The kind and the repeat stay, to add several alike.
        set({ label: "", date: "", until: "" })
      }}
    >
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        deselectable={false}
        aria-label={t("calendar.kind")}
        value={[form.kind]}
        onValueChange={([kind]) => set({ kind: kind as DayKind })}
      >
        {KINDS.map((kind) => (
          <ToggleGroupItem key={kind} value={kind} className={CHOSEN}>
            {t(DAY_KIND[kind])}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ToggleGroup
        variant="outline"
        size="sm"
        spacing={0}
        deselectable={false}
        aria-label={t("calendar.repeat")}
        value={[form.repeat]}
        onValueChange={([repeat]) => set({ repeat: repeat as CalendarForm["repeat"] })}
      >
        {Object.entries(REPEATS).map(([repeat, label]) => (
          <ToggleGroupItem key={repeat} value={repeat} className={CHOSEN}>
            {t(label)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Input
        aria-label={t("calendar.name")}
        placeholder={t("calendar.name")}
        value={form.label}
        onChange={(event) => set({ label: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-2">
        <div className="grid min-w-0 gap-1">
          <label className="text-muted-foreground text-xs" htmlFor={`${id}-date`}>
            {t("calendar.date")}
          </label>
          <Input
            id={`${id}-date`}
            type="date"
            aria-invalid={refused || undefined}
            value={form.date}
            onChange={(event) => set({ date: event.target.value })}
          />
        </div>
        {form.repeat === "once" ? (
          <div className="grid min-w-0 gap-1">
            <label className="text-muted-foreground text-xs" htmlFor={`${id}-until`}>
              {t("calendar.until")}
            </label>
            <Input
              id={`${id}-until`}
              type="date"
              aria-invalid={refused || undefined}
              value={form.until}
              onChange={(event) => set({ until: event.target.value })}
            />
          </div>
        ) : null}
      </div>
      {refused ? (
        <p role="alert" className="text-destructive text-sm">
          {t("calendar.invalid")}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit">{t("common.add")}</Button>
      </DialogFooter>
    </form>
  )
}

function Entries({ change }: { change: (next: Calendar) => void }): ReactNode {
  const { calendar = [], t } = useViewer()
  const text = useEntryText()
  const { ask, dialog } = useConfirm()
  return (
    <>
      <ul aria-label={t("calendar")} className="max-h-56 overflow-y-auto">
        {calendar.map((entry) => {
          const { name, when } = text(entry)
          return (
            <li key={keyOf(entry)} className="flex items-center gap-2 py-1">
              <span
                aria-hidden="true"
                className="dv-gantt-swatch size-3 flex-none rounded-sm"
                data-day={entry.kind}
              />
              <span className="min-w-0 flex-1">
                {name}: <span className="text-muted-foreground">{when}</span>
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t("calendar.remove", { name })}
                data-agent-confirm={`${t("calendar.remove", { name })}: ${when}`}
                onClick={() =>
                  ask({
                    title: t("calendar.remove", { name }),
                    description: when,
                    run: () => change(calendar.filter((other) => keyOf(other) !== keyOf(entry))),
                  })
                }
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </li>
          )
        })}
      </ul>
      {dialog}
    </>
  )
}

/** The button and dialog that edit the calendar, when the application takes its changes. */
export function CalendarEditor(): ReactNode {
  const { calendar = [], changeCalendar, t } = useViewer()
  const [open, setOpen] = useState(false)
  if (!changeCalendar) return null
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <CalendarCogIcon data-icon="inline-start" aria-hidden="true" />
        {t("calendar")}
      </Button>
      <Dialog open={open} onOpenChange={(next) => setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("calendar")}</DialogTitle>
            <DialogDescription>{t("calendar.hint")}</DialogDescription>
          </DialogHeader>
          <Entries change={changeCalendar} />
          <AddDay
            add={(entry) =>
              changeCalendar([...calendar.filter((other) => keyOf(other) !== keyOf(entry)), entry])
            }
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
