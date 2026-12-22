"use client"

import { useCallback, useEffect, useRef, useState } from "react"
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
}

export function PreviewFrame({
  src,
  state,
  mode,
  onModeChange,
  view,
  onViewChange,
  onShown,
}: PreviewFrameProps) {
  const [width, setWidth] = useState<Width>("desktop")
  const frame = useRef<HTMLIFrameElement>(null)
  // The preview is a whole viewer: on a small screen it is below the settings, and can wait.
  const [near, setNear] = useState(() => !("IntersectionObserver" in window))
  useEffect(() => {
    if (near || !frame.current) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true)
    })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [near])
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
      </div>
      <div className="builder-frame">
        <iframe
          ref={frame}
          src={near ? src : undefined}
          title="Aperçu"
          style={{ width: WIDTHS[width] }}
        />
      </div>
    </section>
  )
}
