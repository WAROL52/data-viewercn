"use client"

/** The head of a group, in the table and on the board: its name, counts and breakdown. */

import { ChevronRightIcon } from "lucide-react"
import type { ReactNode } from "react"
import { type FieldDef, fieldLabel } from "../model/fields.ts"
import { formatAggregate, type GroupShare } from "../model/table.ts"
import { useViewer } from "./viewer.tsx"

/** How the items of a group spread over another field: a bar, and the same counts in words. */
function Spread({ field, shares }: { field: string; shares: GroupShare[] }): ReactNode {
  const { fields, t } = useViewer()
  // A value without a color of its own gets a step of gray: its place among the values keeps it.
  // A choice field, so it has options.
  const order = (fields[field] as Required<FieldDef>).options.map((o) => o.value)
  const tint = (share: GroupShare) => {
    const step = 85 - 22 * (Math.max(order.indexOf(share.value), 0) % 3)
    const color =
      share.color ?? `color-mix(in oklab, var(--foreground) ${step}%, var(--background))`
    return { "--dv-color": color }
  }
  return (
    <span data-slot="dv-breakdown">
      <span data-slot="dv-spread" aria-hidden="true">
        {shares.map((share) => (
          <span key={share.value} style={{ ...tint(share), flexGrow: share.count }} />
        ))}
      </span>
      <span data-slot="dv-legend">
        <span data-slot="dv-legend-field">{fieldLabel(field, fields[field])}</span>
        {shares.map((share) => (
          <span key={share.value} data-type="select" style={tint(share) as object}>
            {share.label || t("common.noValue")} {share.count}
          </span>
        ))}
      </span>
    </span>
  )
}

export function GroupLine({
  color,
  label,
  count,
  aggregate,
  spread,
}: {
  color: string | undefined
  label: string
  count: number
  /** What the view's aggregate gives for the group; not shown when the view only counts. */
  aggregate: number | string | null
  spread: { field: string; shares: GroupShare[] } | undefined
}): ReactNode {
  const { state, locale, t } = useViewer()
  return (
    <span data-slot="dv-group-line">
      <ChevronRightIcon aria-hidden="true" data-slot="dv-chevron" />
      <span
        data-type={color ? "select" : undefined}
        style={color ? ({ "--dv-color": color } as object) : undefined}
      >
        {label || t("common.noValue")}
      </span>
      <span data-slot="dv-group-badge">{t("common.items", { n: count })}</span>
      {state.aggregate.op === "count" ? null : (
        <span data-slot="dv-group-badge">
          {t(`agg.${state.aggregate.op}`)}: {formatAggregate(aggregate, locale)}
        </span>
      )}
      {spread === undefined ? null : <Spread field={spread.field} shares={spread.shares} />}
    </span>
  )
}
