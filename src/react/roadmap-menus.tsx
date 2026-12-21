"use client"

/**
 * What the roadmap's buttons and the View menu both offer: markers, sort, date fields and zoom.
 * Each is the content of a dropdown menu.
 */

import { ArrowDownWideNarrowIcon, ArrowUpNarrowWideIcon } from "lucide-react"
import type { ReactNode } from "react"
import {
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { fieldLabel } from "../model/fields.ts"
import { dateFieldKeys } from "../model/roadmap.ts"
import { type SortRule, ZOOMS } from "../model/state.ts"
import { useViewer } from "./viewer.tsx"

export function MarkerItems(): ReactNode {
  const { fields, state, api, t } = useViewer()
  const shown = state.markers ?? []
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>{t("roadmap.markers")}</DropdownMenuLabel>
      {dateFieldKeys(fields).map((key) => (
        <DropdownMenuCheckboxItem
          key={key}
          value={key}
          checked={shown.includes(key)}
          onCheckedChange={(on) =>
            void api.setMarkers(on ? [...shown, key] : shown.filter((k) => k !== key))
          }
        >
          {fieldLabel(key, fields[key])}
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuGroup>
  )
}

/** The date fields in use, as the roadmap reads them. */
export function useDateKeys(): { start: string; end: string } {
  const { fields, state } = useViewer()
  const dates = dateFieldKeys(fields)
  const start = state.start ?? dates[0] ?? ""
  return { start, end: state.end ?? dates[1] ?? start }
}

export function DateItems(): ReactNode {
  const { fields, api, t } = useViewer()
  const current = useDateKeys()
  return (
    <>
      {(["start", "end"] as const).map((end) => (
        <DropdownMenuRadioGroup
          key={end}
          name={end}
          aria-label={t(`roadmap.${end}`)}
          // The two lists offer the same fields: a value says which end it is for.
          value={`${end}:${current[end]}`}
          onValueChange={(value) => void api.setDateField(end, String(value).slice(end.length + 1))}
        >
          <DropdownMenuLabel>{t(`roadmap.${end}`)}</DropdownMenuLabel>
          {dateFieldKeys(fields).map((key) => (
            <DropdownMenuRadioItem key={key} value={`${end}:${key}`}>
              {fieldLabel(key, fields[key])}
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value={`${end}:`}>
            {t(end === "start" ? "roadmap.noStart" : "roadmap.noEnd")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      ))}
    </>
  )
}

/** A field pressed again turns its sort round, then removes it; two fields sort at most. */
function cycle(sort: SortRule[], field: string): SortRule[] {
  const at = sort.findIndex((rule) => rule.field === field)
  if (at === -1) return [...sort.slice(0, 1), { field, dir: "asc" }]
  return sort[at]?.dir === "asc"
    ? sort.map((rule) => (rule.field === field ? { field, dir: "desc" } : rule))
    : sort.filter((rule) => rule.field !== field)
}

export function SortItems(): ReactNode {
  const { fields, state, api, t } = useViewer()
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>{t("roadmap.sortNote")}</DropdownMenuLabel>
        {Object.keys(fields)
          .filter((key) => fields[key]?.sortable !== false)
          .map((key) => {
            const rule = state.sort.find((r) => r.field === key)
            const Icon = rule?.dir === "desc" ? ArrowDownWideNarrowIcon : ArrowUpNarrowWideIcon
            return (
              <DropdownMenuCheckboxItem
                key={key}
                value={key}
                checked={rule !== undefined}
                onCheckedChange={() => void api.setSorts(cycle(state.sort, key))}
              >
                {fieldLabel(key, fields[key])}
                {rule ? (
                  <Icon aria-label={t(`toolbar.${rule.dir}`)} className="ms-auto size-3.5" />
                ) : null}
              </DropdownMenuCheckboxItem>
            )
          })}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => void api.setSorts([])}>
          {t("toolbar.noSorting")}
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  )
}

export function ZoomItems(): ReactNode {
  const { state, api, t } = useViewer()
  return (
    <DropdownMenuRadioGroup
      name="zoom"
      value={state.zoom}
      onValueChange={(zoom) => void api.setZoom(String(zoom))}
    >
      <DropdownMenuLabel>{t("toolbar.zoom")}</DropdownMenuLabel>
      {ZOOMS.map((zoom) => (
        <DropdownMenuRadioItem key={zoom} value={zoom}>
          {t(`zoom.${zoom}`)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}
