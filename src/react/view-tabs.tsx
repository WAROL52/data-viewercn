"use client"

/** Saved views as tabs (Q9, Q13): select, save, rename, duplicate, delete and set a default. */
import { confirm } from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Input } from "@ui-sdk/react/input"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs"
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { parseState } from "../model/state.ts"
import { isModified, type SavedView, type ViewStore, viewParams } from "../model/store.ts"
import { useViewer } from "./viewer.tsx"

type ViewAction = "save" | "discard" | "rename" | "duplicate" | "default" | "delete"

export interface ViewTabsProps {
  store: ViewStore
}

export function ViewTabs({ store }: ViewTabsProps): ReactNode {
  const { fields, state, api, t } = useViewer()
  const [views, setViews] = useState<SavedView[]>([])
  const [renaming, setRenaming] = useState<string | null>(null)
  const reload = useCallback(async () => setViews(await store.list()), [store])
  useEffect(() => void reload(), [reload])
  const current = views.find((v) => v.id === state.view)
  const renamed = views.find((v) => v.id === renaming)
  const nameInput = useRef<HTMLInputElement>(null)

  const run = async (action: ViewAction, view: SavedView): Promise<void> => {
    const actions: Record<ViewAction, () => unknown> = {
      save: () => store.set(view.id, { params: viewParams(state) }),
      discard: () => {
        api.apply({ ...parseState(new URLSearchParams(view.params), fields), view: view.id })
      },
      // Rendered at once, so the menu finds the name field when it closes and hands the focus back.
      rename: () => flushSync(() => setRenaming(view.id)),
      duplicate: () => store.duplicate(view.id),
      default: () => store.setDefault(view.id),
      delete: async () => {
        const yes = await confirm({
          title: t("tabs.deleteTitle", { name: view.name }),
          description: t("tabs.deleteDescription"),
          confirmLabel: t("common.delete"),
        })
        if (yes) await store.delete(view.id)
      },
    }
    await actions[action]()
    await reload()
  }

  return (
    <div data-slot="dv-view-tabs">
      <Tabs
        value={current?.id ?? null}
        onValueChange={(id) => {
          const view = views.find((v) => v.id === id) as SavedView
          api.apply({ ...parseState(new URLSearchParams(view.params), fields), view: view.id })
        }}
      >
        <TabsList aria-label={t("tabs.label")}>
          {views.map((view) => (
            <TabsTab key={view.id} value={view.id}>
              {view.name}
              {isModified(view, state, fields) && view.id === state.view ? (
                <em> · {t("tabs.modified")}</em>
              ) : null}
            </TabsTab>
          ))}
        </TabsList>
      </Tabs>
      <Button
        onClick={async () => {
          const created = await store.create({
            name: t("tabs.newName", { n: views.length + 1 }),
            params: viewParams(state),
          })
          await reload()
          api.apply({ ...state, view: created.id })
        }}
      >
        {t("tabs.new")}
      </Button>
      {current ? (
        <Menu onAction={(action) => void run(action as ViewAction, current)}>
          <MenuTrigger aria-label={t("tabs.menu")}>⋯</MenuTrigger>
          {/* Rename hands the focus to the name field rather than back to the trigger. */}
          <MenuContent finalFocus={renamed ? () => nameInput.current : "trigger"}>
            <MenuItem value="save">{t("tabs.save")}</MenuItem>
            <MenuItem value="discard">{t("tabs.discard")}</MenuItem>
            <MenuItem value="rename">{t("common.rename")}</MenuItem>
            <MenuItem value="duplicate">{t("common.duplicate")}</MenuItem>
            <MenuItem value="default">{t("tabs.default")}</MenuItem>
            <MenuItem value="delete" data-agent-confirm={t("tabs.deleteDescription")}>
              {t("common.delete")}
            </MenuItem>
          </MenuContent>
        </Menu>
      ) : null}
      {renamed ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            const name = String(new FormData(event.currentTarget).get("name")).trim()
            if (name) await store.rename(renamed.id, name)
            setRenaming(null)
            await reload()
          }}
        >
          <Input
            ref={nameInput}
            name="name"
            aria-label={t("common.rename")}
            defaultValue={renamed.name}
          />
          <Button type="submit">{t("common.save")}</Button>
        </form>
      ) : null}
    </div>
  )
}
