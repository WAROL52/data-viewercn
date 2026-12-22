"use client"

import { RedoIcon, UndoIcon } from "lucide-react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { downloadText } from "../../src/react/download"
import { applyPreset, PRESETS, type Preset } from "../builder/registry/presets"
import { linkOf, readFile } from "../builder/share"
import { INITIAL, serialize } from "../builder/state"
import type { Builder } from "./use-builder"

/** What acts on the whole configuration. */
export function SessionBar({ builder }: { builder: Builder }) {
  const { state, setState, undo, redo, canUndo, canRedo, notice, announce } = builder
  const file = useRef<HTMLInputElement>(null)
  return (
    <fieldset className="builder-session">
      <legend className="sr-only">Configuration</legend>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Annuler"
        disabled={!canUndo}
        onClick={undo}
      >
        <UndoIcon />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Rétablir"
        disabled={!canRedo}
        onClick={redo}
      >
        <RedoIcon />
      </Button>
      <select
        aria-label="Préréglage"
        value=""
        onChange={(event) => {
          // Every choice but the first, which is the one already shown, is a preset.
          const preset = PRESETS[event.target.selectedIndex - 1] as Preset
          setState(applyPreset(state, preset.id))
          announce(`Préréglage appliqué : ${preset.name}.`)
        }}
      >
        <option value="">Préréglages…</option>
        {PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.name}
          </option>
        ))}
      </select>
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          const link = await linkOf(location.href, state)
          announce(
            await navigator.clipboard.writeText(link).then(
              () => "Lien copié. Il n'emporte pas vos lignes d'exemple.",
              () => "Copie impossible.",
            ),
          )
        }}
      >
        Copier le lien
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          downloadText(serialize(state), "application/json", "data-viewercn-builder.json")
        }
      >
        Exporter
      </Button>
      <Button variant="outline" size="sm" onClick={() => file.current?.click()}>
        Importer
      </Button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        aria-label="Importer un fichier"
        className="sr-only"
        tabIndex={-1}
        onChange={async (event) => {
          const chosen = event.target.files?.[0]
          // The same file can be chosen again.
          event.target.value = ""
          if (!chosen) return
          const read = readFile(await chosen.text())
          if (read) setState(read)
          announce(read ? "Configuration importée." : "Fichier illisible.")
        }}
      />
      <Button variant="ghost" size="sm" onClick={() => setState(INITIAL)}>
        Tout réinitialiser
      </Button>
      <output className="builder-note">{notice}</output>
    </fieldset>
  )
}
