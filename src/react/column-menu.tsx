"use client"

/** The menu of a column header, as GitHub Projects has it. */

import { createMenuController } from "@ui-sdk/react/menu"
import {
  ArrowDownNarrowWideIcon,
  ArrowLeftIcon,
  ArrowLeftToLineIcon,
  ArrowRightIcon,
  ArrowRightToLineIcon,
  ArrowUpNarrowWideIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  EyeOffIcon,
  ListFilterIcon,
  type LucideIcon,
  Rows2Icon,
  TableColumnsSplitIcon,
  XIcon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import { sliceValues } from "../model/engine.ts"
import { titleField } from "../model/fields.ts"
import { filterValues, setFilterValues } from "../model/query.ts"
import { type ColumnMove, moveColumn } from "../model/table.ts"
import { useViewer } from "./viewer.tsx"

type ColumnMenuController = ReturnType<typeof createMenuController<string>>

/**
 * Where a button and its menu meet. One per column header and one per row: a menu opened from code
 * takes the first trigger of its controller for its own.
 */
export function useMenus(): (key: string) => ColumnMenuController {
  const [menus] = useState(() => new Map<string, ColumnMenuController>())
  return (key) => {
    const menu = menus.get(key) ?? createMenuController<string>()
    menus.set(key, menu)
    return menu
  }
}

const MOVES: [ColumnMove, LucideIcon][] = [
  ["left", ArrowLeftIcon],
  ["right", ArrowRightIcon],
  ["start", ArrowLeftToLineIcon],
  ["end", ArrowRightToLineIcon],
]

export function ColumnMenu({
  column,
  controller,
}: {
  column: string
  controller: ColumnMenuController
}): ReactNode {
  return (
    <DropdownMenu controller={controller}>
      <DropdownMenuContent className="w-60">
        <ColumnActions column={column} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** An action that is on: choosing it again takes it off, as the cross says. */
function Toggle({
  icon: Icon,
  on,
  label,
  active,
  disabled = false,
  run,
  stop,
}: {
  icon: LucideIcon
  on: boolean
  label: string
  /** What it reads when it is on. */
  active: string
  disabled?: boolean
  run: () => void
  stop: () => void
}): ReactNode {
  const { t } = useViewer()
  return (
    <DropdownMenuItem
      disabled={disabled}
      {...(on ? { "aria-label": t("column.remove", { label: active }) } : {})}
      onSelect={on ? stop : run}
    >
      <Icon aria-hidden="true" />
      {on ? active : label}
      {on ? <XIcon aria-hidden="true" className="ms-auto" /> : null}
    </DropdownMenuItem>
  )
}

function ColumnActions({ column }: { column: string }): ReactNode {
  const { fields, items, state, result, api, t } = useViewer()
  const groups = result.groups?.map((g) => g.key) ?? []
  const all = Object.keys(fields)
  const shown = state.fields ?? all
  const title = titleField(fields)
  const isTitle = column === title
  const sort = state.sort[0]?.field === column ? state.sort[0].dir : undefined
  const chosen = filterValues(state.q, column)
  const show = (next: string[]): void => void api.setFields(next.join() === all.join() ? [] : next)
  return (
    <>
      <DropdownMenuGroup>
        {(["asc", "desc"] as const).map((dir) => (
          <Toggle
            key={dir}
            icon={dir === "asc" ? ArrowUpNarrowWideIcon : ArrowDownNarrowWideIcon}
            on={sort === dir}
            label={t(`column.sort.${dir}`)}
            active={t(`column.sorted.${dir}`)}
            run={() => api.setSort(column, dir)}
            stop={() => api.setSort("")}
          />
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <ListFilterIcon aria-hidden="true" />
          {t("column.filter")}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-80 min-w-48">
          <DropdownMenuGroup>
            {sliceValues(items, fields, column)
              .filter((entry) => entry.value !== "")
              .map(({ value, label }) => (
                <DropdownMenuCheckboxItem
                  key={value}
                  value={value}
                  checked={chosen.includes(label)}
                  onCheckedChange={(on) =>
                    api.setQuery(
                      setFilterValues(
                        state.q,
                        column,
                        on ? [...chosen, label] : chosen.filter((v) => v !== label),
                      ),
                    )
                  }
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <Toggle
          icon={Rows2Icon}
          on={state.group === column}
          label={t("column.group")}
          active={t("column.grouped")}
          disabled={isTitle}
          run={() => api.setGroup(column)}
          stop={() => api.setGroup("")}
        />
        <Toggle
          icon={TableColumnsSplitIcon}
          on={state.slice === column}
          label={t("column.slice")}
          active={t("column.sliced")}
          disabled={isTitle}
          run={() => api.setSlice(column)}
          stop={() => api.setSlice("")}
        />
      </DropdownMenuGroup>
      {state.group === column ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => api.setClosed(groups)}>
              <ChevronsDownUpIcon aria-hidden="true" />
              {t("column.collapseAll")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => api.setClosed([])}>
              <ChevronsUpDownIcon aria-hidden="true" />
              {t("column.expandAll")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem
          disabled={isTitle}
          onSelect={() => show(shown.filter((key) => key !== column))}
        >
          <EyeOffIcon aria-hidden="true" />
          {t("column.hide")}
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        {MOVES.map(([to, Icon]) => {
          const next = moveColumn(shown, column, to, title)
          return (
            <DropdownMenuItem
              key={to}
              disabled={next.join() === shown.join()}
              onSelect={() => show(next)}
            >
              <Icon aria-hidden="true" />
              {t(`column.move.${to}`)}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuGroup>
    </>
  )
}
