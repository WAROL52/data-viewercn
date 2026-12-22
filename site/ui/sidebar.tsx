"use client"

import { ArrowLeftIcon, ChevronRightIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import type { Mode } from "../builder/registry"
import { type BuilderState, changedIds, projectFields } from "../builder/state"
import { DataPanel } from "./data-panel"
import { LanguagePanel } from "./language-panel"
import { PresetBar } from "./preset-bar"
import { ProjectPanel } from "./project-panel"
import { Selectors } from "./selectors"
import { SessionMenu } from "./session-menu"
import { ThemePanel } from "./theme-panel"
import type { Builder } from "./use-builder"

export type Panel = "theme" | "language" | "data" | "project"

/** What has too much to say for a row: each opens in place of the selectors. */
const PANELS: [id: Panel, title: string, summary: (state: BuilderState) => string][] = [
  [
    "theme",
    "Réglages fins",
    (state) => {
      const changed = changedIds(state).length
      return changed ? `${changed} à la main` : "Aucun"
    },
  ],
  ["language", "Langue", (state) => state.locale],
  ["data", "Champs et données", (state) => `${Object.keys(projectFields(state)).length} champs`],
  ["project", "Projet", (state) => (state.project.framework === "next" ? "Next.js" : "Vite")],
]

export interface SidebarProps {
  builder: Builder
  mode: Mode
  /** The preview's view, as URL params. */
  shown: string
  onStart: (query: string) => void
  /** Where the menus of the rows open. */
  side: "end" | "bottom"
}

export function Sidebar({ builder, mode, shown, onStart, side }: SidebarProps) {
  const { state, setState, notice } = builder
  const [panel, setPanel] = useState<Panel>()
  // The row a panel was opened from takes the focus back.
  const left = useRef<Panel>(undefined)
  const rows = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (panel) title.current?.focus()
    else if (left.current)
      rows.current?.querySelector<HTMLElement>(`[data-panel="${left.current}"]`)?.focus()
    left.current = panel
  }, [panel])
  const found = PANELS.find(([id]) => id === panel)
  return (
    <div className="builder-sidebar">
      <SessionMenu builder={builder} />
      {found ? (
        <div className="builder-panel">
          <div className="builder-panel-head">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Retour aux sélecteurs"
              onClick={() => setPanel(undefined)}
            >
              <ArrowLeftIcon />
            </Button>
            <h2 ref={title} tabIndex={-1}>
              {found[1]}
            </h2>
          </div>
          {panel === "theme" ? (
            <ThemePanel state={state} mode={mode} onChange={setState} />
          ) : panel === "language" ? (
            <LanguagePanel state={state} onChange={setState} />
          ) : panel === "data" ? (
            <DataPanel state={state} onChange={setState} shown={shown} onStart={onStart} />
          ) : (
            <ProjectPanel state={state} onChange={setState} />
          )}
        </div>
      ) : (
        <div className="builder-rows" ref={rows}>
          <Selectors state={state} side={side} onChange={setState} />
          {PANELS.map(([id, name, summary]) => (
            <button
              key={id}
              type="button"
              className="builder-row"
              data-panel={id}
              onClick={() => setPanel(id)}
            >
              <span>
                <span className="builder-row-label">{name}</span>
                <span className="builder-row-value">{summary(state)}</span>
              </span>
              <span aria-hidden="true" className="builder-row-mark">
                <ChevronRightIcon />
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="builder-foot">
        <PresetBar builder={builder} />
      </div>
      <output aria-label="Messages" className="builder-note">
        {notice}
      </output>
    </div>
  )
}
