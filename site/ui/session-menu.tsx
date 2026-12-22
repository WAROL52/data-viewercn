"use client"

import { MenuIcon, RedoIcon, UndoIcon } from "lucide-react"
import { useRef } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { downloadText } from "../../src/react/download"
import { linkOf } from "../builder/preset"
import { applyPreset, PRESETS } from "../builder/registry/presets"
import { readFile } from "../builder/share"
import { INITIAL, serialize } from "../builder/state"
import type { Builder } from "./use-builder"

/** What acts on the whole configuration. */
export function SessionMenu({ builder }: { builder: Builder }) {
  const { state, setState, undo, redo, canUndo, canRedo, announce } = builder
  const file = useRef<HTMLInputElement>(null)
  return (
    <fieldset className="builder-session">
      <legend className="sr-only">Configuration</legend>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className="builder-session-menu" />}>
          <MenuIcon data-icon="inline-start" aria-hidden="true" />
          Menu
        </DropdownMenuTrigger>
        <DropdownMenuContent className="builder-menu">
          <DropdownMenuGroup>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Préréglages</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {PRESETS.map((preset) => (
                  <DropdownMenuItem
                    key={preset.id}
                    onClick={() => {
                      setState(applyPreset(state, preset.id))
                      announce(`Préréglage appliqué : ${preset.name}.`)
                    }}
                  >
                    {preset.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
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
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                downloadText(serialize(state), "application/json", "data-viewercn-builder.json")
              }
            >
              Exporter
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => file.current?.click()}>Importer</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setState(INITIAL)}>Tout réinitialiser</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Annuler"
        disabled={!canUndo}
        onClick={undo}
      >
        <UndoIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Rétablir"
        disabled={!canRedo}
        onClick={redo}
      >
        <RedoIcon />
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
    </fieldset>
  )
}
