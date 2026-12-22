"use client"

import { SlidersHorizontalIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { VIEWS, type View } from "../builder/protocol"
import type { Mode } from "../builder/registry"
import { setStart } from "../builder/state"
import { CloseSheet } from "./close"
import { PreviewFrame } from "./preview-frame"
import { ResultPanel } from "./result-panel"
import { Sidebar } from "./sidebar"
import { useBuilder } from "./use-builder"
import { useNarrow } from "./use-narrow"

/** The selectors beside the preview, which takes the rest; the code behind one button. */
export function Builder({ previewSrc }: { previewSrc: string }) {
  const builder = useBuilder()
  const { state, setState } = builder
  const [mode, setMode] = useState<Mode>("light")
  const [view, setView] = useState<View>("table")
  const [shown, setShown] = useState("")
  const narrow = useNarrow()
  const takeStart = (query: string) => {
    // The frame stays on the layout that was taken.
    const layout = new URLSearchParams(query).get("layout")
    setView(VIEWS.find((v) => v === layout) ?? "table")
    setState(setStart(state, query))
  }
  const sidebar = (
    <Sidebar
      builder={builder}
      mode={mode}
      shown={shown}
      onStart={takeStart}
      side={narrow ? "bottom" : "end"}
    />
  )
  return (
    <div className="builder">
      {narrow ? null : (
        <section aria-label="Réglages" className="builder-settings">
          {sidebar}
        </section>
      )}
      <PreviewFrame
        src={previewSrc}
        state={state}
        mode={mode}
        onModeChange={setMode}
        view={view}
        onViewChange={setView}
        onShown={setShown}
        onDemand={narrow}
        actions={
          <>
            {narrow ? (
              <Sheet>
                <SheetTrigger render={<Button variant="outline" />}>
                  <SlidersHorizontalIcon data-icon="inline-start" aria-hidden="true" />
                  Réglages
                </SheetTrigger>
                <SheetContent side="left" className="builder-drawer" showCloseButton={false}>
                  <CloseSheet />
                  <SheetTitle className="sr-only">Réglages</SheetTitle>
                  {sidebar}
                </SheetContent>
              </Sheet>
            ) : null}
            <Sheet>
              <SheetTrigger render={<Button />}>Get Code</SheetTrigger>
              <SheetContent side="right" className="builder-output" showCloseButton={false}>
                <CloseSheet />
                <SheetTitle className="sr-only">Get Code</SheetTitle>
                <ResultPanel state={state} onChange={setState} />
              </SheetContent>
            </Sheet>
          </>
        }
      />
    </div>
  )
}
