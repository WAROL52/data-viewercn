"use client"

/**
 * Saved views as tabs (Q9, Q13, Q24): select, create, rename in place, duplicate, save, reorder,
 * delete, autosave and set a default. shadcn components inside the `viewStrip` primitive.
 */

import { createMenuController } from "@ui-sdk/react/menu"
import { createParts, usePart, usePrimitive } from "@ui-sdk/react/primitive"
import { createTabsController, TabsTabIcon } from "@ui-sdk/react/tabs"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CopyIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SaveIcon,
  StarIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"
import {
  Fragment,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { viewStrip } from "../core/view-tabs/view-tabs"
import { defaultState, LAYOUTS, type Layout, parseState, serializeState } from "../model/state"
import { isModified, type SavedView, type ViewStore, viewParams } from "../model/store"
import { useConfirm } from "./confirm"
import { LAYOUT_ICONS } from "./layout-icons"
import { type OpenViewAction, useViewer } from "./viewer"

const parts = createParts(viewStrip, { item: "div", input: "input" })

type ViewAction = OpenViewAction | "left" | "right"

export interface ViewTabsProps {
  store: ViewStore
}

export function ViewTabs({ store }: ViewTabsProps): ReactNode {
  const { fields, state, api, t, setOpenView } = useViewer()
  const [views, setViews] = useState<SavedView[]>([])
  const [defaultId, setDefaultId] = useState<string>()
  const [tabs] = useState(() => createTabsController())
  const [menu] = useState(() => createMenuController<string>())
  const { ask, dialog } = useConfirm()
  const current = views.find((v) => v.id === state.view)
  const modified = current !== undefined && isModified(current, state, fields)

  const reload = useCallback(async (): Promise<SavedView[]> => {
    const [list, byDefault] = await Promise.all([store.list(), store.getDefault()])
    setViews(list)
    setDefaultId(byDefault?.id)
    return list
  }, [store])

  const stateOf = useCallback(
    (view: SavedView) => ({
      ...parseState(new URLSearchParams(view.params), fields),
      view: view.id,
    }),
    [fields],
  )
  const show = (view: SavedView): void => void api.apply(stateOf(view))
  /** Does what would leave the open view, asking first if that loses changes. */
  const leave = (go: () => unknown): void => {
    if (!current || !modified || current.autosave) return void go()
    ask({
      title: t("tabs.unsavedTitle", { name: current.name }),
      description: t("tabs.unsavedDescription"),
      confirmLabel: t("tabs.dontSave"),
      run: () => void go(),
      save: () => void store.set(current.id, { params }).then(reload).then(go),
    })
  }

  // Without any parameter, the default view (Q13). Only as the page arrives.
  const arriving = useRef(serializeState(state).toString() === "")
  useEffect(() => {
    const first = arriving.current
    arriving.current = false
    void (async () => {
      await reload()
      const view = first ? await store.getDefault() : undefined
      if (view) api.apply(stateOf(view), { reason: "view-default" })
    })()
  }, [store, reload, stateOf, api])

  // Autosave writes what changes while its view stays open, never what a link or a switch brings.
  const params = viewParams(state)
  const last = useRef({ view: state.view, params })
  useEffect(() => {
    const previous = last.current
    last.current = { view: state.view, params }
    if (current?.autosave && previous.view === state.view && previous.params !== params) {
      void store.set(current.id, { params }).then(reload)
    }
  }, [state.view, params, current, store, reload])

  const rootRef = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs again when the selection or the tabs change, which is what moves the selected element
  useEffect(() => {
    // A tab chosen from the URL may sit outside what the strip shows.
    const tab = rootRef.current?.querySelector('[role="tab"][aria-selected="true"]')
    tab?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [current?.id, views.length])

  /** Creates a view right after another, and opens it. */
  const add = async (input: { name: string; params: string }, after?: string): Promise<void> => {
    const created = await store.create(input)
    await place(created, after)
  }
  const place = async (created: SavedView, after?: string): Promise<void> => {
    if (after) {
      const ids = views.map((v) => v.id)
      ids.splice(ids.indexOf(after) + 1, 0, created.id)
      await store.reorder(ids)
    }
    await reload()
    show(created)
  }
  const duplicate = async (view: SavedView): Promise<void> => {
    const copy = await store.duplicate(view.id)
    // A copy of the open view is a copy of what it shows, saved or not.
    const shown = view === current ? params : view.params
    await store.set(copy.id, { params: shown })
    await place({ ...copy, params: shown }, view.id)
  }
  const newName = (): string => t("tabs.newName", { n: views.length + 1 })
  const discard = (view: SavedView): void =>
    ask({
      title: t("tabs.discardTitle", { name: view.name }),
      description: t("tabs.unsavedDescription"),
      confirmLabel: t("tabs.discard"),
      run: () => show(view),
    })

  // The filter line and the View menu act on the open view through the tabs, which hold the store.
  const runOpen = useRef<(action: OpenViewAction) => unknown>(undefined)
  const openId = current?.id
  const unsaved = modified && !current?.autosave
  useEffect(() => {
    if (openId === undefined) return
    setOpenView({ unsaved, run: (action) => void runOpen.current?.(action) })
    return () => setOpenView(undefined)
  }, [openId, unsaved, setOpenView])

  const remove = async (view: SavedView): Promise<void> => {
    const index = views.findIndex((v) => v.id === view.id)
    const neighbor = views[index - 1] ?? views[index + 1]
    await store.delete(view.id)
    if (view === current && neighbor) show(neighbor)
    await reload()
    if (neighbor) tabs.focus()
  }

  return (
    <Strip
      rootRef={rootRef}
      views={views}
      label={t("tabs.label")}
      onReorder={async (ids) => {
        await store.reorder(ids)
        await reload()
      }}
      onRename={async (id, name) => {
        await store.rename(id, name)
        await reload()
      }}
    >
      {({ order, editing, move, startRename }) => {
        const byId = new Map(views.map((v) => [v.id, v]))
        const run = async (action: ViewAction, view: SavedView): Promise<void> => {
          const index = order.indexOf(view.id)
          const actions: Record<ViewAction, () => unknown> = {
            // Rendered at once, so the field takes the focus before the menu would give it back.
            rename: () => flushSync(() => startRename(view.id)),
            // A copy of the open view carries its changes along; another one's would drop them.
            duplicate: () => (view === current ? duplicate(view) : leave(() => duplicate(view))),
            save: () => store.set(view.id, { params }).then(reload),
            "save-as": () => add({ name: newName(), params }, view.id),
            discard: () => discard(view),
            left: () => move(view.id, index - 1),
            right: () => move(view.id, index + 1),
            delete: () =>
              ask({
                title: t("tabs.deleteTitle", { name: view.name }),
                description: t("tabs.deleteDescription"),
                run: () => void remove(view),
              }),
          }
          await actions[action]()
        }
        runOpen.current = (action) => current && run(action, current)
        return (
          <>
            {/* The tabs scroll; "New view" follows them and stays in sight. The line under the row is
                drawn inside, so that the open tab covers it and the scrollbar runs below it. */}
            <div className="flex items-start">
              <div
                data-slot="dv-strip-scroller"
                className="peer min-w-0 overflow-x-auto [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
              >
                <div className="w-max shadow-[inset_0_-1px_0_var(--border)]">
                  <Tabs
                    controller={tabs}
                    value={current?.id ?? null}
                    onValueChange={(id) => leave(() => show(byId.get(id as string) as SavedView))}
                  >
                    <TabsList
                      variant="line"
                      aria-label={t("tabs.label")}
                      className="h-auto gap-0 p-0 group-data-horizontal/tabs:h-auto"
                    >
                      {order
                        .filter((id) => byId.has(id))
                        .map((id) => {
                          const view = byId.get(id) as SavedView
                          const open = view === current
                          const Icon =
                            LAYOUT_ICONS[
                              open
                                ? state.layout
                                : parseState(new URLSearchParams(view.params), fields).layout
                            ]
                          return (
                            <parts.Item
                              key={id}
                              value={id}
                              // A separator follows each tab, unseen around the open one.
                              className="group/tab relative flex shrink-0 items-center after:h-4 after:w-px after:bg-border has-[+*_[aria-selected=true]]:after:opacity-0 has-[[aria-selected=true]]:after:opacity-0 last:after:hidden data-[dragging]:opacity-60"
                            >
                              <TabsTrigger
                                value={id}
                                className="h-9 flex-none gap-2 rounded-b-none border border-b-0 border-transparent px-6 font-normal text-muted-foreground group-data-[editing]/tab:hidden after:hidden data-[selected]:border-border! data-[selected]:bg-background! data-[selected]:font-medium data-[selected]:text-foreground"
                              >
                                <TabsTabIcon>
                                  <Icon />
                                </TabsTabIcon>
                                {view.name}
                                {open && modified ? (
                                  <span className="size-2 rounded-full bg-primary">
                                    <span className="sr-only"> {t("tabs.modified")}</span>
                                  </span>
                                ) : null}
                              </TabsTrigger>
                              {editing === id ? (
                                <parts.Input
                                  render={<Input />}
                                  aria-label={t("common.rename")}
                                  className="h-9 w-48"
                                />
                              ) : null}
                              <DropdownMenuTrigger
                                controller={menu}
                                payload={id}
                                data-no-drag=""
                                // For the pointer: a list of tabs holds tabs only. The keys have the
                                // button after the strip.
                                tabIndex={-1}
                                aria-hidden="true"
                                aria-label={t("tabs.optionsFor", { name: view.name })}
                                render={<Button variant="ghost" size="icon-xs" />}
                                className="absolute end-0.5 opacity-0 group-focus-within/tab:opacity-100 group-[:hover]/tab:opacity-100 group-data-[editing]/tab:hidden data-[popup-open]:opacity-100 pointer-coarse:opacity-100"
                              >
                                <EllipsisIcon aria-hidden="true" />
                              </DropdownMenuTrigger>
                            </parts.Item>
                          )
                        })}
                    </TabsList>
                  </Tabs>
                </div>
              </div>
              {/* Set apart from a tab cut off by the scroll. */}
              <div className="flex h-9 shrink-0 items-center gap-1 pe-1 shadow-[inset_0_-1px_0_var(--border)] before:hidden before:h-4 before:w-px before:bg-border peer-has-[[role=tab]]:before:block">
                {/* The options of the open view, for the keys: shown when they are there. */}
                {current ? (
                  <DropdownMenuTrigger
                    controller={menu}
                    payload={current.id}
                    aria-label={t("tabs.optionsFor", { name: current.name })}
                    render={<Button variant="ghost" size="icon-xs" />}
                    className="overflow-hidden opacity-0 not-focus-visible:not-data-[popup-open]:-mx-0.5 not-focus-visible:not-data-[popup-open]:w-0 focus-visible:opacity-100 data-[popup-open]:opacity-100"
                  >
                    <EllipsisIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                ) : null}
                <DropdownMenu
                  onAction={(value) => {
                    if (value === "duplicate") void duplicate(current as SavedView)
                    else {
                      const layout = value as Layout
                      const params = viewParams({ ...defaultState(), layout })
                      leave(() => add({ name: newName(), params }))
                    }
                  }}
                >
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" />}
                    className="font-normal text-muted-foreground"
                  >
                    <PlusIcon data-icon="inline-start" aria-hidden="true" />
                    {/* On a narrow screen the sign is enough, and the tabs keep the room. */}
                    <span className="max-sm:sr-only">{t("tabs.new")}</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-52">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>{t("toolbar.layout")}</DropdownMenuLabel>
                      {LAYOUTS.map((layout) => {
                        const Icon = LAYOUT_ICONS[layout]
                        return (
                          <DropdownMenuItem key={layout} value={layout}>
                            <Icon aria-hidden="true" />
                            {t(`layout.${layout}`)}
                          </DropdownMenuItem>
                        )
                      })}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuItem value="duplicate" disabled={!current}>
                        <CopyIcon aria-hidden="true" />
                        {t("tabs.duplicateView")}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="h-9 flex-1 shadow-[inset_0_-1px_0_var(--border)]" />
            </div>
            {/* One menu for every tab, outside the strip: its keys and presses stay its own. */}
            <DropdownMenu
              controller={menu}
              onAction={(action) =>
                void run(action as ViewAction, byId.get(menu.getPayload() as string) as SavedView)
              }
              onCheckedChange={async (checked, details) => {
                const view = byId.get(menu.getPayload() as string) as SavedView
                if (details.value === "autosave") {
                  // Turned on for the open view, it saves what that view shows.
                  const now = checked && view === current
                  await store.set(view.id, { autosave: checked, ...(now && { params }) })
                } else {
                  await store.setDefault(checked ? view.id : undefined)
                }
                await reload()
              }}
            >
              <DropdownMenuContent className="w-60">
                {(menuState) =>
                  // Nothing while the menu has no view, as before it first opens.
                  views
                    .filter((view) => view.id === menuState.payload)
                    .map((view) => {
                      const index = order.indexOf(view.id)
                      const unsaved = view === current && modified
                      return (
                        <Fragment key={view.id}>
                          <DropdownMenuGroup>
                            <DropdownMenuItem value="rename">
                              <PencilIcon aria-hidden="true" />
                              {t("common.rename")}
                            </DropdownMenuItem>
                            <DropdownMenuItem value="duplicate">
                              <CopyIcon aria-hidden="true" />
                              {t("common.duplicate")}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            {unsaved ? (
                              <DropdownMenuItem value="save">
                                <SaveIcon aria-hidden="true" />
                                {t("tabs.save")}
                              </DropdownMenuItem>
                            ) : null}
                            {view === current ? (
                              <DropdownMenuItem value="save-as">
                                <PlusIcon aria-hidden="true" />
                                {t("tabs.saveAs")}
                              </DropdownMenuItem>
                            ) : null}
                            {unsaved ? (
                              <DropdownMenuItem value="discard">
                                <Undo2Icon aria-hidden="true" />
                                {t("tabs.discard")}
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuCheckboxItem
                              value="autosave"
                              checked={view.autosave === true}
                              closeOnSelect
                            >
                              <RefreshCwIcon aria-hidden="true" />
                              {t("tabs.autosave")}
                            </DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem
                              value="default"
                              checked={defaultId === view.id}
                              closeOnSelect
                            >
                              <StarIcon aria-hidden="true" />
                              {t("tabs.default")}
                            </DropdownMenuCheckboxItem>
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <DropdownMenuItem value="left" disabled={index === 0}>
                              <ArrowLeftIcon aria-hidden="true" />
                              {t("tabs.left")}
                            </DropdownMenuItem>
                            <DropdownMenuItem value="right" disabled={index === order.length - 1}>
                              <ArrowRightIcon aria-hidden="true" />
                              {t("tabs.right")}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuGroup>
                            <DropdownMenuItem
                              value="delete"
                              variant="destructive"
                              data-agent-confirm={t("tabs.deleteDescription")}
                            >
                              <Trash2Icon aria-hidden="true" />
                              {t("common.delete")}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </Fragment>
                      )
                    })
                }
              </DropdownMenuContent>
            </DropdownMenu>
            {dialog}
          </>
        )
      }}
    </Strip>
  )
}

interface StripApi {
  order: string[]
  editing: string | null
  move: (id: string, index: number) => boolean
  startRename: (id: string) => boolean
}

/** The `viewStrip` root, handing its order and its api to what it wraps. */
function Strip({
  rootRef,
  views,
  label,
  onReorder,
  onRename,
  children,
}: {
  rootRef: Ref<HTMLDivElement>
  views: SavedView[]
  label: string
  onReorder: (ids: string[]) => void
  onRename: (id: string, name: string) => void
  children: (strip: StripApi) => ReactNode
}): ReactNode {
  const ids = useMemo(() => views.map((v) => v.id), [views])
  const names = useMemo(() => Object.fromEntries(views.map((v) => [v.id, v.name])), [views])
  const handle = usePrimitive(viewStrip, {
    value: ids,
    names,
    label,
    onValueChange: onReorder,
    onRename,
  })
  return usePart(
    handle,
    "root",
    {},
    {
      ref: rootRef,
      className: "min-w-0",
      children: ({ order, editing }: { order: string[]; editing: string | null }) =>
        children({ order, editing, move: handle.api.move, startRename: handle.api.startRename }),
    },
    "div",
  )
}
