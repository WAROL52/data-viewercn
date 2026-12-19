"use client"

import { type ReactNode, useState } from "react"
/** The question asked before something is deleted. */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useViewer } from "./viewer.tsx"

export interface Question {
  title: string
  description: string
  /** Runs on a yes. */
  run: () => void
}

/** `ask` opens the dialog; render `dialog` anywhere inside the viewer. */
export function useConfirm(): { ask: (question: Question) => void; dialog: ReactNode } {
  const { t } = useViewer()
  const [question, setQuestion] = useState<Question | null>(null)
  const [open, setOpen] = useState(false)
  const ask = (next: Question): void => {
    setQuestion(next)
    setOpen(true)
  }
  const dialog = (
    <AlertDialog open={open} onOpenChange={(next) => setOpen(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question?.title}</AlertDialogTitle>
          <AlertDialogDescription>{question?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setOpen(false)
              question?.run()
            }}
          >
            {t("common.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
  return { ask, dialog }
}
