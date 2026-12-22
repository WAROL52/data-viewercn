"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { VIEWS, type View } from "../builder/protocol"
import type { Mode } from "../builder/registry"
import { resetAll, setStart } from "../builder/state"
import { DataPanel } from "./data-panel"
import { LanguagePanel } from "./language-panel"
import { PreviewFrame } from "./preview-frame"
import { ProjectPanel } from "./project-panel"
import { ResultPanel } from "./result-panel"
import { ThemePanel } from "./theme-panel"
import { useBuilder } from "./use-builder"

/** Settings, preview, result. */
export function Builder({ previewSrc }: { previewSrc: string }) {
  const [state, setState] = useBuilder()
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
        <Button variant="outline" size="sm" onClick={() => setState(resetAll(state))}>
          Tout réinitialiser
        </Button>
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
