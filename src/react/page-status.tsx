"use client"

/**
 * Where a view that comes a page at a time stands: how much of it is there, how to get more, and
 * why a request failed. Nothing for a view whose items are all there.
 */
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { useViewer } from "./viewer.tsx"

export function PageStatus(): ReactNode {
  const { pages, result, t } = useViewer()
  if (!pages) return null
  if (pages.error)
    return (
      <div data-slot="dv-pages" role="alert" className="flex items-center gap-3 text-sm">
        <span className="text-destructive">{t("common.loadFailed")}</span>
        <Button variant="outline" size="sm" onClick={pages.retry}>
          {t("common.retry")}
        </Button>
      </div>
    )
  if (pages.whole && !pages.loading) return null
  return (
    <div data-slot="dv-pages" className="flex items-center gap-3 text-sm text-muted-foreground">
      <span role="status">
        {pages.loading && (pages.whole || result.items.length === 0)
          ? t("common.loading")
          : t("common.loaded", { n: result.items.length, total: result.total })}
      </span>
      {pages.hasMore ? (
        <Button variant="outline" size="sm" disabled={pages.loading} onClick={pages.loadMore}>
          {t("common.loadMore")}
        </Button>
      ) : null}
    </div>
  )
}
