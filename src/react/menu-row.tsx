"use client"

/** The rows of an option menu, as in GitHub's View menu: what is chosen, and a submenu to change it. */

import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import { useViewer } from "./viewer.tsx"

export interface Choice {
  value: string
  label: string
}

/** A row of a menu: an option, what it holds, and a submenu to change it. */
export function Row({
  icon: Icon,
  label,
  value,
  empty = false,
  name,
  children,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  /** Nothing is chosen. */
  empty?: boolean
  name?: string
  children: ReactNode
}): ReactNode {
  const { t } = useViewer()
  return (
    <DropdownMenuSub>
      {/* The value takes the free room, the arrow follows it. */}
      <DropdownMenuSubTrigger aria-label={name} className="gap-3 py-2 [&>svg:last-child]:ms-0">
        <Icon aria-hidden="true" className="text-muted-foreground" />
        <span className="text-muted-foreground">{t("toolbar.row", { label })}</span>
        <span
          className={`ms-auto flex min-w-0 items-center gap-1.5 ps-3 ${empty ? "italic text-muted-foreground" : ""}`}
        >
          {value}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-44">{children}</DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

/** A row that picks one of a few values. */
export function Choose({
  name,
  value,
  choices,
  onChange,
  children,
  ...row
}: {
  icon: LucideIcon
  label: string
  name: string
  value: string
  choices: Choice[]
  onChange: (value: string) => void
  children?: ReactNode
}): ReactNode {
  return (
    <Row
      {...row}
      empty={value === ""}
      value={<span className="truncate">{choices.find((c) => c.value === value)?.label}</span>}
    >
      <DropdownMenuRadioGroup name={name} value={value} onValueChange={(v) => onChange(String(v))}>
        {choices.map((choice) => (
          <DropdownMenuRadioItem key={choice.value} value={choice.value}>
            {choice.label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      {children}
    </Row>
  )
}
