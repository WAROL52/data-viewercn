"use client"

/** The side panel of "Slice by" (Q15): the values of one field, with how many items hold each. */

import { ChevronDownIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { slicesOf, sliceValues } from "../model/engine.ts"
import { fieldLabel, titleField } from "../model/fields.ts"
import { useFillHeight } from "./use-fill-height.ts"
import { useViewer } from "./viewer.tsx"

/** A toggle needs a value even for the items without one. */
const PREFIX = "="

export function SlicePanel(): ReactNode {
  const { fields, state, result, api, t } = useViewer()
  // As high as the layouts beside it, which end where the window does.
  const [height, fill] = useFillHeight()
  const key = state.slice
  if (!key) return null
  const label = fieldLabel(key, fields[key])
  const chosen = state.sliceValue === undefined ? [] : [PREFIX + state.sliceValue]
  return (
    // Stacked over the layout on a narrow screen, it leaves it most of the window.
    <aside
      data-slot="dv-slice"
      ref={fill}
      style={{ height }}
      className="flex max-h-64 flex-col gap-1 sm:max-h-none"
    >
      <div className="flex items-center justify-between gap-2 ps-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${t("toolbar.row", { label: t("toolbar.slice") })} ${label}`}
            render={<Button variant="ghost" size="sm" className="-ms-2.5 min-w-0 font-semibold" />}
          >
            <span className="truncate">{label}</span>
            <ChevronDownIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuRadioGroup
              name="slice"
              value={key}
              onValueChange={(next) => api.setSlice(String(next))}
            >
              {Object.keys(fields)
                .filter((name) => name !== titleField(fields))
                .map((name) => (
                  <DropdownMenuRadioItem key={name} value={name}>
                    {fieldLabel(name, fields[name])}
                  </DropdownMenuRadioItem>
                ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("slice.close")}
          onClick={() => api.setSlice("")}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <div data-slot="dv-slice-list" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ToggleGroup
          orientation="vertical"
          aria-label={label}
          spacing={0.5}
          className="w-full"
          value={chosen}
          onValueChange={([next]) => api.setSlice(key, next?.slice(PREFIX.length))}
        >
          {(result.slices
            ? slicesOf(fields, key, result.slices)
            : sliceValues(result.filtered, fields, key)
          ).map((entry) => {
            const color = fields[key]?.options?.find((o) => o.value === entry.value)?.color
            return (
              <ToggleGroupItem
                key={entry.value}
                value={PREFIX + entry.value}
                className="justify-start gap-2 font-normal data-[pressed]:font-medium"
              >
                {color ? (
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: color }}
                  />
                ) : null}
                <span className="truncate">{entry.label || t("common.noValue")}</span>
                <span className="ms-auto ps-3 text-muted-foreground tabular-nums">
                  {entry.count}
                </span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </div>
    </aside>
  )
}
