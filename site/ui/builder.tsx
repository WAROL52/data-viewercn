"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Mode } from "../builder/registry"
import { resetAll } from "../builder/state"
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
  return (
    <div className="builder">
      <section aria-label="Réglages" className="builder-settings">
        <Tabs defaultValue="theme">
          <TabsList>
            <TabsTrigger value="theme">Thème</TabsTrigger>
            <TabsTrigger value="language">Langue</TabsTrigger>
            <TabsTrigger value="project">Projet</TabsTrigger>
          </TabsList>
          <TabsContent value="theme">
            <ThemePanel state={state} mode={mode} onChange={setState} />
          </TabsContent>
          <TabsContent value="language">
            <LanguagePanel state={state} onChange={setState} />
          </TabsContent>
          <TabsContent value="project">
            <ProjectPanel state={state} onChange={setState} />
          </TabsContent>
        </Tabs>
        <Button variant="outline" size="sm" onClick={() => setState(resetAll(state))}>
          Tout réinitialiser
        </Button>
      </section>
      <PreviewFrame src={previewSrc} state={state} mode={mode} onModeChange={setMode} />
      <ResultPanel state={state} onChange={setState} />
    </div>
  )
}
