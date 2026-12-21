"use client"

/** The menu of a row: open the item, and whatever the app adds with `itemActions`. */

import type { createMenuController } from "@ui-sdk/react/menu"
import { PanelRightOpenIcon } from "lucide-react"
import type { ReactNode } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import type { Item } from "../model/fields.ts"
import { useItemActions, useViewer } from "./viewer.tsx"

export function RowMenu({
  item,
  controller,
}: {
  item: Item
  controller: ReturnType<typeof createMenuController<string>>
}): ReactNode {
  const { api, t } = useViewer()
  const itemActions = useItemActions()
  const extra = itemActions?.(item)
  return (
    <DropdownMenu controller={controller}>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => api.openItem(String(item.id))}>
            <PanelRightOpenIcon aria-hidden="true" />
            {t("table.openDetail")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {extra ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>{extra}</DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
