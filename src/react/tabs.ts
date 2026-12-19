"use client"
/** Saved-view tabs (Q13, Q24): rename, duplicate, delete, save, discard, default, autosave, reorder. */
import { type FormEvent, type ReactElement, useCallback, useEffect, useState } from "react"
import { parseState, serializeState } from "../core/state.ts"
import { isModified, type SavedView, type ViewStore } from "../core/store.ts"
import { h, StateLink, useViewer } from "./core.ts"

/** The ids with `id` moved to `index`. */
function moved(views: SavedView[], id: string, index: number): string[] {
  const ids = views.map((v) => v.id).filter((x) => x !== id)
  ids.splice(index, 0, id)
  return ids
}

export function ViewTabs(props: { store: ViewStore; initialViews?: SavedView[] }): ReactElement {
  const ctx = useViewer()
  const t = ctx.t
  const [views, setViews] = useState<SavedView[]>(props.initialViews ?? [])
  const [defaultId, setDefaultId] = useState<string | undefined>()
  const [renaming, setRenaming] = useState<string | undefined>()
  const [confirming, setConfirming] = useState<string | undefined>()
  const { store } = props
  const reload = useCallback(async (): Promise<void> => {
    setViews(await store.list())
    setDefaultId((await store.getDefault())?.id)
  }, [store])
  const current = serializeState({ ...ctx.state, view: undefined }).toString()
  const active = views.find((v) => v.id === ctx.state.view)
  const activeModified = active
    ? isModified(active, { ...ctx.state, view: undefined }, ctx.fields)
    : false
  const stateOf = (v: SavedView) => ({
    ...parseState(new URLSearchParams(v.params), ctx.fields),
    view: v.id,
  })
  const run = (fn: () => Promise<unknown>) => async (): Promise<void> => {
    await fn()
    await reload()
  }

  useEffect(() => {
    void reload()
  }, [reload])
  useEffect(() => {
    if (active?.autosave && activeModified)
      void store.set(active.id, { params: current }).then(reload)
  }, [active, activeModified, current, store, reload])

  const item = (
    label: string,
    onClick: () => void,
    extra: Record<string, unknown> = {},
  ): ReactElement =>
    h(
      "li",
      { key: label, role: "none" },
      h("button", { type: "button", role: "menuitem", onClick, ...extra }, label),
    )
  const menu = (v: SavedView, i: number): ReactElement =>
    h(
      "details",
      { className: "dv-menu" },
      h("summary", { "aria-label": `${t("tabs.menu")}: ${v.name}` }, "▾"),
      h(
        "ul",
        { role: "menu" },
        item(t("common.rename"), () => setRenaming(v.id)),
        item(
          t("common.duplicate"),
          run(() => store.duplicate(v.id)),
        ),
        item(
          t("tabs.save"),
          run(() => store.set(v.id, { params: current })),
        ),
        item(t("tabs.discard"), () => ctx.setState(stateOf(v))),
        item(
          t("tabs.saveAs"),
          run(() => store.create({ name: `${v.name} (copy)`, params: current })),
        ),
        item(
          t("tabs.default"),
          run(() => store.setDefault(v.id)),
          { "aria-pressed": defaultId === v.id },
        ),
        item(
          t("tabs.autosave"),
          run(() => store.set(v.id, { autosave: !v.autosave })),
          { "aria-pressed": Boolean(v.autosave) },
        ),
        item(
          t("tabs.left"),
          run(() => store.reorder(moved(views, v.id, i - 1))),
          { disabled: i === 0 },
        ),
        item(
          t("tabs.right"),
          run(() => store.reorder(moved(views, v.id, i + 1))),
          { disabled: i === views.length - 1 },
        ),
        item(
          confirming === v.id ? t("tabs.confirmDelete") : t("common.delete"),
          confirming === v.id
            ? run(async () => {
                setConfirming(undefined)
                await store.delete(v.id)
              })
            : () => setConfirming(v.id),
          { "data-danger": "true" },
        ),
      ),
    )
  return h(
    "div",
    { className: "dv-tabs", role: "tablist" },
    ...views.map((v, i) =>
      h(
        "span",
        { key: v.id, className: "dv-tab", role: "tab", "aria-selected": v.id === ctx.state.view },
        renaming === v.id
          ? h(
              "form",
              {
                onSubmit: (e: FormEvent<HTMLFormElement>) => {
                  e.preventDefault()
                  const name = String(new FormData(e.currentTarget).get("name"))
                  setRenaming(undefined)
                  void store.rename(v.id, name).then(reload)
                },
              },
              h("input", {
                name: "name",
                defaultValue: v.name,
                autoFocus: true,
                "aria-label": t("common.rename"),
              }),
            )
          : h(
              StateLink,
              { next: stateOf(v), current: v.id === ctx.state.view },
              v.name,
              v.id === ctx.state.view && activeModified
                ? h("em", null, ` · ${t("tabs.modified")}`)
                : null,
              defaultId === v.id ? " ★" : "",
            ),
        menu(v, i),
      ),
    ),
    h(
      "button",
      {
        type: "button",
        className: "dv-tab-new",
        "aria-label": t("tabs.untitled"),
        onClick: run(() => store.create({ name: t("tabs.untitled"), params: current })),
      },
      "+",
    ),
  )
}
