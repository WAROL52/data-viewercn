"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VIEWS, type View } from "../builder/protocol"
import type { Mode } from "../builder/registry"
import { setStart } from "../builder/state"
import { DataPanel } from "./data-panel"
import { LanguagePanel } from "./language-panel"
import { PreviewFrame } from "./preview-frame"
import { ProjectPanel } from "./project-panel"
import { ResultPanel } from "./result-panel"
import { SessionBar } from "./session-bar"
import { ThemePanel } from "./theme-panel"
import { useBuilder } from "./use-builder"

/** Settings, preview, result. */
export function Builder({ previewSrc }: { previewSrc: string }) {
  const builder = useBuilder()
  const { state, setState } = builder
  const [mode, setMode] = useState<Mode>("light")
  const [view, setView] = useState<View>("table")
  const [shown, setShown] = useState("")
  const takeStart = (query: string) => {
    // The frame stays on the layout that was taken.
    const layout = new URLSearchParams(query).get("layout")
    setView(VIEWS.find((v) => v === layout) ?? "table")
    setState(setStart(state, query))
  }
  return (
    <div className="builder">
      <section aria-label="Réglages" className="builder-settings">
        <SessionBar builder={builder} />
        <Tabs defaultValue="theme">
          <TabsList>
            <TabsTrigger value="theme">Thème</TabsTrigger>
            <TabsTrigger value="language">Langue</TabsTrigger>
            <TabsTrigger value="data">Données</TabsTrigger>
            <TabsTrigger value="project">Projet</TabsTrigger>
          </TabsList>
          <TabsContent value="theme">
            <ThemePanel state={state} mode={mode} onChange={setState} />
          </TabsContent>
          <TabsContent value="language">
            <LanguagePanel state={state} onChange={setState} />
          </TabsContent>
          <TabsContent value="data">
            <DataPanel state={state} onChange={setState} shown={shown} onStart={takeStart} />
          </TabsContent>
          <TabsContent value="project">
            <ProjectPanel state={state} onChange={setState} />
          </TabsContent>
        </Tabs>
      </section>
      <PreviewFrame
        src={previewSrc}
        state={state}
        mode={mode}
        onModeChange={setMode}
        view={view}
        onViewChange={setView}
        onShown={setShown}
      />
      <ResultPanel state={state} onChange={setState} />
    </div>
  )
}
