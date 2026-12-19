"use client"

/** Menus opened from code, by key. */

import { createMenuController } from "@ui-sdk/react/menu"
import { useState } from "react"

export type MenuController = ReturnType<typeof createMenuController<string>>

/**
 * Where a button and its menu meet. One per column header and one per row: a menu opened from code
 * takes the first trigger of its controller for its own.
 */
export function useMenus(): (key: string) => MenuController {
  const [menus] = useState(() => new Map<string, MenuController>())
  return (key) => {
    const menu = menus.get(key) ?? createMenuController<string>()
    menus.set(key, menu)
    return menu
  }
}
