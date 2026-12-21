"use client"

/** The first line of a view, as GitHub Projects draws it: a title, then the app's own tools. */
import { LockIcon, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

export interface ViewHeaderProps {
  title: ReactNode
  /** The icon before the title. A lock by default. */
  icon?: LucideIcon
  /** The tools on the right: buttons, menus, badges. */
  children?: ReactNode
}

export function ViewHeader({ title, icon: Icon = LockIcon, children }: ViewHeaderProps): ReactNode {
  return (
    <header data-slot="dv-header" className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-2 text-xl font-semibold">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{title}</span>
      </h2>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  )
}
