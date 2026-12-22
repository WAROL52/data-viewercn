"use client"

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { configMessage, readReady, readView, VIEWS, type View } from "../builder/protocol"
import type { Mode } from "../builder/registry"
import type { BuilderState } from "../builder/state"
import { Segmented } from "./segmented"

const NAMES: Record<View, string> = {
  table: "Table",
  board: "Board",
  roadmap: "Roadmap",
  chart: "Graphiques",
  dashboard: "Dashboard",
}

const WIDTHS = { mobile: "390px", tablet: "768px", desktop: "100%" } as const
type Width = keyof typeof WIDTHS

export interface PreviewFrameProps {
  src: string
  state: BuilderState
  mode: Mode
  onModeChange: (mode: Mode) => void
  view: View
  onViewChange: (view: View) => void
  /** The preview's view, as URL params, each time it changes. */
  onShown: (query: string) => void
  /** What the bar holds at its end. */
  actions?: ReactNode
  /** Whether the views are only loaded once asked for. */
  onDemand: boolean
}

export function PreviewFrame({
  src,
  state,
  mode,
  onModeChange,
  view,
  onViewChange,
  onShown,
  actions,
  onDemand,
}: PreviewFrameProps) {
  const [width, setWidth] = useState<Width>("desktop")
  const frame = useRef<HTMLIFrameElement>(null)
  // The preview is a whole viewer: on a phone it waits until the page is being used.
  const [used, setUsed] = useState(false)
  const load = used || !onDemand
  useEffect(() => {
    if (load) return
    const use = () => setUsed(true)
    window.addEventListener("pointerdown", use)
    window.addEventListener("keydown", use)
    return () => {
      window.removeEventListener("pointerdown", use)
      window.removeEventListener("keydown", use)
    }
  }, [load])
  // The preview says when it can listen; before that, a message would be lost.
  const [ready, setReady] = useState(false)
  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage(configMessage(state, mode, view), location.origin)
  }, [state, mode, view])
  useEffect(() => {
    if (ready) send()
  }, [ready, send])
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const query = readView(event.data)
      if (query !== undefined) onShown(query)
      if (!readReady(event.data)) return
      setReady(true)
      // A preview that was reloaded asks again.
      send()
    }
    window.addEventListener("message", listen)
    return () => window.removeEventListener("message", listen)
  }, [send, onShown])
  return (
    <section aria-label="Aperçu" className="builder-preview">
      <div className="builder-bar">
        <Segmented
          label="Vue"
          name="view"
          value={view}
          options={VIEWS.map((v) => [v, NAMES[v]] as const)}
          onChange={onViewChange}
        />
        <Segmented
          label="Mode"
          name="mode"
          value={mode}
          options={[
            ["light", "Clair"],
            ["dark", "Sombre"],
          ]}
          onChange={onModeChange}
        />
        <Segmented
          label="Largeur"
          name="width"
          value={width}
          options={[
            ["mobile", "Mobile"],
            ["tablet", "Tablette"],
            ["desktop", "Bureau"],
          ]}
          onChange={setWidth}
        />
        <a href={`${src}?view=${view}`} target="_blank" rel="noreferrer">
          Ouvrir l'aperçu seul
        </a>
        <div className="builder-actions">{actions}</div>
      </div>
      <div className="builder-frame">
        {load ? null : (
          <Button variant="outline" className="builder-load" onClick={() => setUsed(true)}>
            Afficher l'aperçu
          </Button>
        )}
        <iframe
          ref={frame}
          src={load ? src : undefined}
          title="Aperçu"
          style={{ width: WIDTHS[width] }}
        />
      </div>
    </section>
  )
}
