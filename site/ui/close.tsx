"use client"

import { XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { SheetClose } from "@/components/ui/sheet"

/** shadcn's own close button names itself in English: this page is in French. */
const content = <XIcon aria-hidden="true" />
const button = (
  <Button variant="ghost" size="icon-sm" className="builder-close" aria-label="Fermer" />
)

export const CloseSheet = () => <SheetClose render={button}>{content}</SheetClose>
export const CloseDialog = () => <DialogClose render={button}>{content}</DialogClose>
