"use client"

/** The end of a column that has more cards to read: they come when it scrolls into view. */
import { type ReactNode, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { type ColumnPages, useViewer } from "./viewer.tsx"

export function MoreCards({ pages, column }: { pages: ColumnPages; column: string }): ReactNode {
  const { t } = useViewer()
  const end = useRef<HTMLDivElement>(null)
  const { loading, loadMore } = pages
  useEffect(() => {
    if (loading) return
    // A new observer says where the end is now, also after a page that left it in view.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) loadMore()
    })
    seen.observe(end.current as HTMLElement)
    return () => seen.disconnect()
  }, [loading, loadMore])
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
