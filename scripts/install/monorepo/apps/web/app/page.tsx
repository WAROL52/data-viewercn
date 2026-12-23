"use client"

import { Issues } from "@acme/data-views/issues"
import { keepsEscape } from "@acme/data-views/popups"
import { Button } from "@acme/ui/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@acme/ui/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@acme/ui/components/ui/dropdown-menu"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"

/** An application on Base UI, with the data views of a package on UI SDK: in the page, or in a dialog. */
function App() {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const tenant = useSearchParams().get("tenant") ?? "acme"
  const [dialog, setDialog] = useState(false)
  const [picked, setPicked] = useState("nothing")
  const views = (
    <Issues
      tenant={tenant}
      search={search}
      navigate={(next, mode) => router[mode](next ? `${pathname}?${next}` : pathname)}
    />
  )
  return (
    <main className="grid gap-4 p-4">
      <header className="flex items-center gap-2">
        <h1 className="text-lg font-semibold">Issues of {tenant}</h1>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline">App menu</Button>} />
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => setPicked("settings")}>Settings</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button onClick={() => setDialog(true)}>Open in a dialog</Button>
        <output aria-label="Picked">{picked}</output>
      </header>
      {dialog ? null : views}
      <Dialog
        open={dialog}
        onOpenChange={(open, details) => {
          // One Escape closes the popup of a view first, not the dialog around it as well.
          if (!keepsEscape(details)) setDialog(open)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-[90vw]">
          <DialogTitle>Issues in a dialog</DialogTitle>
          {views}
        </DialogContent>
      </Dialog>
    </main>
  )
}

export default function Page() {
  return (
    <Suspense>
      <App />
    </Suspense>
  )
}
