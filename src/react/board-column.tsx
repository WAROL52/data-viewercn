"use client"

/** The head of a board column: its name, its counts and its menu; and the dialog of its limit. */

import {
  ArrowLeftIcon,
  ArrowLeftToLineIcon,
  ArrowRightIcon,
  ArrowRightToLineIcon,
  EllipsisIcon,
  EyeOffIcon,
  GaugeIcon,
  type LucideIcon,
  PlusIcon,
} from "lucide-react"
import { type CSSProperties, type ElementType, type ReactNode, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import type { BoardColumn } from "../model/board"
import { limitOf } from "../model/state"
import type { ColumnMove } from "../model/table"
import { useViewer } from "./viewer"

const MOVES: [ColumnMove, LucideIcon][] = [
  ["left", ArrowLeftIcon],
  ["right", ArrowRightIcon],
  ["start", ArrowLeftToLineIcon],
  ["end", ArrowRightToLineIcon],
]

export function ColumnHead({
  head,
  column,
  name,
  count,
  sum,
  onLimit,
  onMove,
  first,
  last,
}: {
  /** The part of the board that carries the column. */
  head: ElementType<{
    value: string
    className: string
    style?: CSSProperties
    children: ReactNode
  }>
  column: BoardColumn
  name: string
  count: number
  /** What the summed field adds up to, ready to show. */
  sum: string | undefined
  onLimit: () => void
  onMove: (to: ColumnMove) => void
  /** Whether no column shown is before it, or after it. */
  first: boolean
  last: boolean
}): ReactNode {
  const { state, api, t } = useViewer()
  const limit = limitOf(state, column.key)
  const over = limit !== undefined && count > limit
  const Head = head
  return (
    <Head
      value={column.key}
      className="dv-column-head"
      {...(column.color ? { style: { "--dv-color": column.color } as CSSProperties } : {})}
    >
      <span className="dv-dot" aria-hidden="true" />
      <h3>{name}</h3>
      <Badge variant={over ? "destructive" : "secondary"}>
        {limit === undefined ? count : `${count} / ${limit}`}
      </Badge>
      {over ? <span className="dv-hidden">{t("board.over", { limit })}</span> : null}
      {sum === undefined ? null : <span className="dv-sum">{sum}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("board.columnMenu", { column: name })}
          render={<Button variant="ghost" size="icon-xs" className="ms-auto" />}
          data-no-drag=""
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={onLimit}>
              <GaugeIcon aria-hidden="true" />
              {t("board.setLimit")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => void api.setHiddenColumns([...(state.hidden ?? []), column.key])}
            >
              <EyeOffIcon aria-hidden="true" />
              {t("board.hide")}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {MOVES.map(([to, Icon]) => (
              <DropdownMenuItem
                key={to}
                disabled={to === "left" || to === "start" ? first : last}
                onSelect={() => onMove(to)}
              >
                <Icon aria-hidden="true" />
                {t(`column.move.${to}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </Head>
  )
}

/** The button after the last column, to choose which columns are shown. */
export function AddColumn({ columns }: { columns: { key: string; name: string }[] }): ReactNode {
  const { state, api, t } = useViewer()
  const hidden = state.hidden ?? []
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("board.addColumn")}
        render={<Button variant="outline" size="icon" />}
      >
        <PlusIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          {columns.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.key}
              value={column.key}
              checked={!hidden.includes(column.key)}
              onCheckedChange={(on) =>
                void api.setHiddenColumns(
                  on ? hidden.filter((k) => k !== column.key) : [...hidden, column.key],
                )
              }
            >
              {column.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LimitForm({ column, onClose }: { column: string; onClose: () => void }): ReactNode {
  const { state, api, t } = useViewer()
  const [draft, setDraft] = useState(String(limitOf(state, column) ?? ""))
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void api.setColumnLimit(column, Number(draft))
        onClose()
      }}
      className="grid gap-3"
    >
      <Input
        type="number"
        min={1}
        step={1}
        aria-label={t("board.limit")}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <DialogFooter>
        <Button type="submit">{t("common.save")}</Button>
      </DialogFooter>
    </form>
  )
}

/** Asks for the limit of a column, when one is given. */
export function LimitDialog({
  column,
  onClose,
}: {
  column: string | null
  onClose: () => void
}): ReactNode {
  const { t } = useViewer()
  return (
    <Dialog open={column !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>{t("board.limit")}</DialogTitle>
          <DialogDescription>{t("board.limitHint")}</DialogDescription>
        </DialogHeader>
        {column === null ? null : <LimitForm column={column} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
