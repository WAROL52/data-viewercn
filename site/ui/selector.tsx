"use client"

import { ChevronsUpDownIcon } from "lucide-react"
import type { ReactNode } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export interface Option {
  value: string
  label: string
  /** A color, a shape, the letters of a font: drawn beside the label, read by nobody. */
  mark?: ReactNode
}

/** A row of the sidebar: what it sets, what it holds, and the menu that changes it. */
export function Selector({
  label,
  value,
  options,
  side,
  onChange,
}: {
  label: string
  value: string
  options: readonly Option[]
  side: "end" | "bottom"
  onChange: (value: string) => void
}) {
  const current = options.find((option) => option.value === value) as Option
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="builder-row"
        aria-label={`${label} : ${current.label}`}
        aria-haspopup="menu"
      >
        <span>
          <span className="builder-row-label">{label}</span>
          <span className="builder-row-value">{current.label}</span>
        </span>
        <span aria-hidden="true" className="builder-row-mark">
          {current.mark ?? <ChevronsUpDownIcon />}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="start" aria-label={label} className="builder-menu">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as string)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnSelect>
              {option.mark ? <span aria-hidden="true">{option.mark}</span> : null}
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
