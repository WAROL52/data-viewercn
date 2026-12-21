/** Test helper: a DataViewer on a memory URL with a layout inside. */
import { type ReactNode, useMemo } from "react"
import type { Fields, Item } from "../model/fields.ts"
import { createMemoryUrlAdapter, type UrlAdapter } from "../model/url-adapter.ts"
import { useAdapterLocation, useViewState } from "./use-view-state.ts"
import { DataViewer, type DataViewerProps } from "./viewer.tsx"

export function Harness({
  fields,
  items,
  search = "",
  adapter,
  children,
  ...props
}: {
  fields: Fields
  items: Item[]
  search?: string
  adapter?: UrlAdapter
  children: ReactNode
} & Partial<DataViewerProps>): ReactNode {
  const own = useMemo(() => adapter ?? createMemoryUrlAdapter(search), [adapter, search])
  const [value, onValueChange] = useViewState(fields, useAdapterLocation(own))
  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      {...props}
    >
      {children}
    </DataViewer>
  )
}
