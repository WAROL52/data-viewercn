"use client"

import { CopyIcon, ShuffleIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { presetCode, readPreset } from "../builder/preset"
import { shuffle } from "../builder/shuffle"
import { CloseDialog } from "./close"
import type { Builder } from "./use-builder"

const PROBLEMS = {
  invalid: "Code illisible.",
  version: "Ce code vient d'une version plus récente du builder.",
} as const

/** The configuration's code: to copy, to open, and a look drawn at random. */
export function PresetBar({ builder }: { builder: Builder }) {
  const { state, setState, announce } = builder
  const [code, setCode] = useState("")
  useEffect(() => {
    let current = true
    void presetCode(state).then((next) => {
      if (current) setCode(next)
    })
    return () => {
      current = false
    }
  }, [state])
  return (
    <>
      <Button
        variant="outline"
        className="builder-code"
        aria-label={`Copier le code de preset ${code}`}
        onClick={async () =>
          announce(
            await navigator.clipboard.writeText(`--preset ${code}`).then(
              () => "Code copié. Il n'emporte pas vos lignes d'exemple.",
              () => "Copie impossible.",
            ),
          )
        }
      >
        <span>--preset {code}</span>
        <CopyIcon aria-hidden="true" />
      </Button>
      <OpenPreset builder={builder} />
      <Button variant="outline" onClick={() => setState(shuffle(state))}>
        <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
        Mélanger
      </Button>
    </>
  )
}

function OpenPreset({ builder }: { builder: Builder }) {
  const { state, setState, announce } = builder
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [problem, setProblem] = useState("")
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setText("")
        setProblem("")
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>Ouvrir un preset</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <CloseDialog />
        <DialogTitle>Ouvrir un preset</DialogTitle>
        <DialogDescription>
          Un code de ce builder, un lien partagé, ou un code de ui.shadcn.com/create.
        </DialogDescription>
        <form
          className="builder-open"
          onSubmit={async (event) => {
            event.preventDefault()
            const read = await readPreset(text, state)
            if ("error" in read) {
              setProblem(PROBLEMS[read.error])
              return
            }
            setState(read.state)
            setOpen(false)
            announce("Preset ouvert. « Annuler » revient à la configuration d'avant.")
          }}
        >
          <Input
            aria-label="Code de preset"
            value={text}
            aria-invalid={problem !== ""}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit">Ouvrir</Button>
        </form>
        {problem ? <p role="alert">{problem}</p> : null}
      </DialogContent>
    </Dialog>
  )
}
