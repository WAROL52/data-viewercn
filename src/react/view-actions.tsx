"use client"

/**
 * What can be done with the view as a whole: copy its link, take its items away as a file, give it
 * the screen, and reset or move the dashboard. Each is a button the app places where it wants,
 * usually in `ViewHeader`.
 */
import { DownloadIcon, EllipsisIcon, LinkIcon, MaximizeIcon, MinimizeIcon } from "lucide-react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { type DashboardDef, defaultDashboard, parseDashboard } from "../model/dashboard.ts"
import { toCsv, toJson } from "../model/export.ts"
import { buildTable } from "../model/table.ts"
import { useConfirm } from "./confirm.tsx"
import { downloadText } from "./download.ts"
import { useViewer } from "./viewer.tsx"

/** How long "Link copied" stays. */
const SAID = 2000

export function CopyLink({ url }: { url?: () => string }): ReactNode {
  const { t } = useViewer()
  const [said, setSaid] = useState<"" | "actions.copied" | "actions.copyFailed">("")
  useEffect(() => {
    if (!said) return
    const timer = setTimeout(() => setSaid(""), SAID)
    return () => clearTimeout(timer)
  }, [said])
  const copy = async (): Promise<void> => {
    try {
      // The view is in the URL: the link is the whole of it.
      await navigator.clipboard.writeText(url ? url() : window.location.href)
      setSaid("actions.copied")
    } catch {
      setSaid("actions.copyFailed")
    }
  }
  return (
    <>
      <Button variant="outline" onClick={() => void copy()}>
        <LinkIcon data-icon="inline-start" aria-hidden="true" />
        {t("actions.copyLink")}
      </Button>
      <span role="status" className="text-sm text-muted-foreground empty:sr-only">
        {said ? t(said) : ""}
      </span>
    </>
  )
}

/** The items in view as a file, with the columns the view shows. */
export function ExportMenu({ name = "items" }: { name?: string }): ReactNode {
  const { fields, state, result, t } = useViewer()
  const save = (format: "csv" | "json"): void => {
    const columns = buildTable(result, fields, state).columns.map((column) => column.key)
    if (format === "json")
      downloadText(toJson(result.items, columns), "application/json", `${name}.json`)
    // The mark at the start tells a spreadsheet the text is UTF-8.
    else downloadText(`\u{FEFF}${toCsv(result.items, fields, columns)}`, "text/csv", `${name}.csv`)
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <DownloadIcon data-icon="inline-start" aria-hidden="true" />
        {t("actions.export")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => save("csv")}>CSV</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => save("json")}>JSON</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The viewer over the whole screen. It covers the page itself, not only through the screen's full
 * screen: menus and dialogs are drawn in the page, and would be left out of a single element's.
 */
export function FullScreen(): ReactNode {
  const { t } = useViewer()
  const [full, setFull] = useState(false)
  const button = useRef<HTMLSpanElement>(null)
  const label = t(full ? "actions.exitFullscreen" : "actions.fullscreen")
  useEffect(() => {
    if (!full) return
    const viewer = button.current?.closest('[data-slot="viewer"]')
    viewer?.setAttribute("data-full", "")
    return () => viewer?.removeAttribute("data-full")
  }, [full])
  // Escape leaves the screen's full screen without a word to the button.
  useEffect(() => {
    const follow = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener("fullscreenchange", follow)
    return () => document.removeEventListener("fullscreenchange", follow)
  }, [])
  const toggle = async (next: boolean): Promise<void> => {
    setFull(next)
    // Layouts take the height left under their top: from the top of the page.
    if (next) window.scrollTo(0, 0)
    try {
      if (next) await document.documentElement.requestFullscreen?.()
      else if (document.fullscreenElement) await document.exitFullscreen()
    } catch {
      // Refused: the viewer covers the window all the same.
    }
  }
  const Icon = full ? MinimizeIcon : MaximizeIcon
  return (
    <span ref={button}>
      <Button variant="outline" size="icon" aria-label={label} onClick={() => void toggle(!full)}>
        <Icon aria-hidden="true" />
      </Button>
    </span>
  )
}

export interface DashboardMenuProps {
  value: DashboardDef
  onValueChange: (next: DashboardDef) => void
  /** The dashboard a reset gives back. */
  initial?: () => DashboardDef
}

/** The dashboard as a whole: reset it, or take it to another browser as a file. */
export function DashboardMenu({
  value,
  onValueChange,
  initial = defaultDashboard,
}: DashboardMenuProps): ReactNode {
  const { state, t } = useViewer()
  const { ask, dialog } = useConfirm()
  const input = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)
  if (state.layout !== "dashboard") return null
  const read = async (file: File): Promise<void> => {
    const next = parseDashboard(await file.text())
    setFailed(!next)
    if (next)
      ask({
        title: t("actions.importQuestion"),
        description: t("actions.replaceWarning"),
        confirmLabel: t("actions.replace"),
        run: () => onValueChange(next),
      })
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("actions.dashboardOptions")}
          render={<Button variant="outline" size="icon" />}
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={() =>
              downloadText(JSON.stringify(value, null, 2), "application/json", "dashboard.json")
            }
          >
            {t("actions.exportDashboard")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => input.current?.click()}>
            {t("actions.importDashboard")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            data-agent-confirm={t("actions.replaceWarning")}
            onSelect={() =>
              ask({
                title: t("actions.resetQuestion"),
                description: t("actions.replaceWarning"),
                confirmLabel: t("actions.reset"),
                run: () => onValueChange(initial()),
              })
            }
          >
            {t("actions.resetDashboard")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          // A file input always has its list, empty when nothing was chosen.
          const [file] = event.target.files as FileList
          event.target.value = ""
          if (file) void read(file)
        }}
      />
      {failed ? (
        <span role="alert" className="text-sm text-destructive">
          {t("actions.importFailed")}
        </span>
      ) : null}
      {dialog}
    </>
  )
}
