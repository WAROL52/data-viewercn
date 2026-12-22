"use client"

/** The page inside the builder's frame: the real views, painted with the settings it is sent. */
import { useEffect, useMemo, useState } from "react"
import {
  calendar as demoCalendar,
  fields as demoFields,
  items as demoItems,
} from "../../playground/lib/demo-data"
import { type DashboardDef, defaultDashboard } from "../../src/model/dashboard"
import type { Item } from "../../src/model/fields"
import { createTranslator, type Messages } from "../../src/model/i18n"
import { serializeState } from "../../src/model/state"
import { createStorageViewStore } from "../../src/model/store"
import { createMemoryUrlAdapter } from "../../src/model/url-adapter"
import { ChartOptionsContext } from "../../src/react/chart"
import { ItemDetail } from "../../src/react/detail"
import { Layouts } from "../../src/react/layouts"
import { Toolbar } from "../../src/react/toolbar"
import { useAdapterLocation, useViewState } from "../../src/react/use-view-state"
import { ViewHeader } from "../../src/react/view-header"
import { ViewTabs } from "../../src/react/view-tabs"
import { DataViewer } from "../../src/react/viewer"
import { todayOf } from "../builder/data"
import {
  type Config,
  configMessage,
  readConfig,
  readyMessage,
  VIEWS,
  viewMessage,
} from "../builder/protocol"
import { restore } from "../builder/state"
import { STORAGE_KEY } from "../builder/storage"

/** Opened alone, the preview draws what the builder left in this browser. */
function ownConfig(): Config {
  const asked = new URLSearchParams(location.search).get("view")
  const view = VIEWS.find((v) => v === asked) ?? "table"
  const mode = window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  return configMessage(restore(localStorage.getItem(STORAGE_KEY)), mode, view)
}

function useConfig(): Config | undefined {
  const [config, setConfig] = useState<Config>()
  useEffect(() => {
    const framing = window.parent
    if (framing === window) {
      const load = () => setConfig(ownConfig())
      load()
      window.addEventListener("storage", load)
      return () => window.removeEventListener("storage", load)
    }
    const listen = (event: MessageEvent) => {
      if (event.source !== framing || event.origin !== location.origin) return
      const sent = readConfig(event.data)
      if (sent) setConfig(sent)
    }
    window.addEventListener("message", listen)
    framing.postMessage(readyMessage(), location.origin)
    return () => window.removeEventListener("message", listen)
  }, [])
  return config
}

export function Preview() {
  const config = useConfig()
  useEffect(() => {
    if (!config) return
    const root = document.documentElement
    root.classList.toggle("dark", config.mode === "dark")
    root.classList.toggle("light", config.mode === "light")
    root.lang = config.locale
  }, [config])
  if (!config) return <p role="status">Chargement de l'aperçu…</p>
  return (
    <>
      <style data-preview="">{config.css}</style>
      {/* Other fields are another view altogether. */}
      <PreviewViewer key={JSON.stringify(config.data)} config={config} />
    </>
  )
}

/** Saved views of the preview last as long as the page. */
function memoryStorage() {
  const kept = new Map<string, string>()
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  }
}

/** A query on a layout. */
const onLayout = (query: string, layout: string): URLSearchParams => {
  const params = new URLSearchParams(query)
  params.set("layout", layout)
  return params
}

function PreviewViewer({ config }: { config: Config }) {
  const { view, locale, css, start, data } = config
  const fields = data?.fields ?? demoFields
  const messages = config.messages as Partial<Messages>
  const [adapter] = useState(() => createMemoryUrlAdapter(onLayout(start, view).toString()))
  // Writing tells the adapter's readers: after the render, not during it.
  // Another view keeps how this one was arranged.
  useEffect(() => {
    adapter.write(onLayout(adapter.read().toString(), view), "replace")
  }, [adapter, view])
  const [opened, setOpened] = useState(start)
  useEffect(() => {
    if (opened === start) return
    setOpened(start)
    adapter.write(onLayout(start, view), "replace")
  }, [adapter, opened, start, view])
  const [value, onValueChange] = useViewState(fields, useAdapterLocation(adapter))
  // The builder offers to start from what is shown here.
  const shown = serializeState(value).toString()
  useEffect(() => {
    if (window.parent !== window) window.parent.postMessage(viewMessage(shown), location.origin)
  }, [shown])
  const [items, setItems] = useState<Item[]>(data?.items ?? demoItems)
  const today = data ? todayOf(data.items, data.fields) : "2026-03-10"
  const [calendar, setCalendar] = useState(demoCalendar)
  const [edited, setDashboard] = useState<DashboardDef>()
  const [store] = useState(() => createStorageViewStore(memoryStorage()))
  // Until it is edited, the dashboard's titles are those of the language.
  const dashboard = useMemo(
    () => edited ?? defaultDashboard(createTranslator({ locale, messages })),
    [edited, locale, messages],
  )
  // A chart reads some colors as it draws: a new function has it draw again with the new theme.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the stylesheet is what changes it
  const redraw = useMemo(
    () =>
      <T,>(option: T): T =>
        option,
    [css],
  )
  return (
    <ChartOptionsContext value={redraw}>
      <DataViewer
        aria-label="Aperçu"
        fields={fields}
        items={items}
        value={value}
        onValueChange={onValueChange}
        locale={locale}
        messages={messages}
        {...(today ? { today } : {})}
        calendar={calendar}
        onCalendarChange={setCalendar}
        onItemChange={(item, patch) =>
          setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
        }
      >
        <ViewHeader title="data-viewercn" />
        <ViewTabs store={store} />
        <Toolbar />
        <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
        <ItemDetail />
      </DataViewer>
    </ChartOptionsContext>
  )
}
