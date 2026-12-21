"use client"

/** The end of a column that has more cards to read: they come when it scrolls into view. */
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { useWhenSeen } from "./use-when-seen.ts"
import { type ColumnPages, useViewer } from "./viewer.tsx"

export function MoreCards({ pages, column }: { pages: ColumnPages; column: string }): ReactNode {
  const { t } = useViewer()
  const { loading, loadMore } = pages
  const end = useWhenSeen(loading, loadMore)
  return (
    <div ref={end} data-slot="dv-more">
      <Button
        variant="ghost"
        size="sm"
        className="w-full"
        disabled={loading}
        aria-label={t("board.loadMore", { column })}
        onClick={loadMore}
      >
        {t("common.loadMore")}
      </Button>
    </div>
  )
}
