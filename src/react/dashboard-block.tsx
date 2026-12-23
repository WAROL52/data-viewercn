"use client"

/**
 * What a dashboard block shows: a viewer of its own over the dashboard's items, with its own view
 * state and its own menu. Nothing of it goes to the URL.
 */
import { CalculatorIcon, FilterIcon, SigmaIcon, SlidersHorizontalIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Toggle } from "@/components/ui/toggle"
import { blockState, type DashBlock } from "../model/dashboard"
import { aggregate, type ViewResult } from "../model/engine"
import { fieldLabel, type Item } from "../model/fields"
import { AGG_OPS, type AggOp, type ViewState } from "../model/state"
import { viewParams } from "../model/store"
import { formatAggregate } from "../model/table"
import { ItemDetail } from "./detail"
import { SearchBox } from "./filter-box"
import { Choose } from "./menu-row"
import { PageStatus } from "./page-status"
import { ViewOptions } from "./toolbar"
import { Boxed } from "./use-fill-height"
import { Sliced, ViewBody } from "./view-body"
import { DataViewer, type Pages, useItemActions, useViewer } from "./viewer"

/** The one number of a stat block. */
function Stat(): ReactNode {
  const { fields, state, result, pages, t, locale } = useViewer()
  const { op, field } = state.aggregate
  // A server's numbers on their way: none is better than a wrong one.
  if (pages?.loading && result.aggregate === undefined)
    return <p className="dv-empty">{t("common.loading")}</p>
  // Nor is the count of the items that are not there.
  if (pages?.error) return <PageStatus />
  const value =
    result.aggregate === undefined
      ? aggregate(result.items, state.aggregate, fields)
      : result.aggregate
  return (
    <p className="dv-stat-value">
      <strong>{op === "count" ? result.total : formatAggregate(value, locale)}</strong>
      <span>
        {field ? `${t(`agg.${op}`)}, ${fieldLabel(field, fields[field])}` : t(`agg.${op}`)}
      </span>
    </p>
  )
}

/** What a stat counts: the calculation, and the number field it is made on. */
function StatOptions({
  label,
  onChange,
}: {
  label: string
  onChange: (state: ViewState) => void
}): ReactNode {
  const { fields, state, t } = useViewer()
  const numbers = Object.keys(fields).filter((key) => fields[key]?.type === "number")
  const { op, field = numbers[0] } = state.aggregate
  const set = (nextOp: AggOp, nextField: string | undefined): void =>
    onChange({
      ...state,
      aggregate: nextOp === "count" ? { op: nextOp } : { op: nextOp, field: nextField as string },
    })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} render={<Button variant="ghost" size="icon-sm" />}>
        <SlidersHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <Choose
            icon={SigmaIcon}
            name="op"
            label={t("dashboard.calculation")}
            value={op}
            // Without a number field, items can only be counted.
            choices={(numbers.length ? AGG_OPS : (["count"] as const)).map((value) => ({
              value,
              label: t(`agg.${value}`),
            }))}
            onChange={(next) => set(next as AggOp, field)}
          />
          {op === "count" ? null : (
            <Choose
              icon={CalculatorIcon}
              name="field"
              label={t("dashboard.field")}
              value={field as string}
              choices={numbers.map((value) => ({ value, label: fieldLabel(value, fields[value]) }))}
              onChange={(next) => set(op, next)}
            />
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export interface BlockViewProps {
  block: DashBlock
  /** Takes the block's view once it changes, as URL params. */
  onViewChange: (view: string) => void
  /** What comes before the block's buttons: its grip and its title. */
  heading: ReactNode
  /** What comes after them. */
  actions?: ReactNode
}

export function BlockView({ block, onViewChange, heading, actions }: BlockViewProps): ReactNode {
  const parent = useViewer()
  const itemActions = useItemActions()
  const { fields, t } = parent
  // How the block is being read (an open item, closed groups) is not part of what it is.
  const [reading, setReading] = useState<Pick<ViewState, "item" | "closed">>({})
  const [filtering, setFiltering] = useState(false)
  const value: ViewState = { ...blockState(block, fields), ...reading }
  const change = ({ item, closed, ...next }: ViewState): void => {
    setReading({ ...(item ? { item } : {}), ...(closed ? { closed } : {}) })
    const params = viewParams(next)
    if (params !== viewParams(value)) onViewChange(params)
  }
  if (block.kind === "text")
    return (
      <>
        <header>
          {heading}
          {actions}
        </header>
        <p>{block.text}</p>
      </>
    )
  const viewer = (read: { items: Item[] } | { result: ViewResult; pages: Pages }): ReactNode => (
    <DataViewer
      aria-label={block.title}
      fields={fields}
      {...("result" in read
        ? { result: read.result, pages: read.pages, items: read.result.items }
        : read)}
      value={value}
      onValueChange={change}
      locale={parent.locale}
      t={t}
      today={parent.today}
      {...(parent.calendar ? { calendar: parent.calendar } : {})}
      {...(parent.changeCalendar ? { onCalendarChange: parent.changeCalendar } : {})}
      {...(parent.me ? { me: parent.me } : {})}
      {...(itemActions ? { itemActions } : {})}
      {...(parent.editable ? { onItemChange: parent.commit } : {})}
    >
      <header>
        {heading}
        <Toggle
          size="sm"
          aria-label={t("dashboard.filterOf", { name: block.title })}
          pressed={filtering || value.q !== ""}
          onPressedChange={(on) => {
            setFiltering(on)
            // Closing the field takes its filter away: nothing filters unseen.
            if (!on && value.q) change({ ...value, q: "" })
          }}
        >
          <FilterIcon aria-hidden="true" />
        </Toggle>
        {block.kind === "stat" ? (
          <StatOptions label={t("dashboard.configure", { name: block.title })} onChange={change} />
        ) : (
          <ViewOptions label={t("dashboard.configure", { name: block.title })} />
        )}
        {actions}
      </header>
      {filtering || value.q ? (
        <div data-slot="dv-block-filter">
          <SearchBox />
        </div>
      ) : null}
      <div data-slot="dv-block-body">
        {block.kind === "stat" ? (
          <Stat />
        ) : (
          <Boxed value={true}>
            <Sliced>
              <ViewBody />
            </Sliced>
          </Boxed>
        )}
      </div>
      <ItemDetail />
    </DataViewer>
  )
  // Items a server holds: it reads the block's view of them. Else they are those of the dashboard.
  const held = parent.pages?.held
  return held
    ? held({ state: value, within: parent.state, numbers: block.kind === "stat" }, viewer)
    : viewer({ items: parent.result.items })
}
