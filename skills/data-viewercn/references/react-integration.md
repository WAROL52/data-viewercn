# Integrate in React

All viewer files are client components. Import paths below assume the shadcn alias; adjust to `@/data-viewercn/...` as installed.

## 1. Describe the fields

```ts
// fields.ts
import { defineFields, field } from "@/data-viewercn/model/fields"

export const fields = defineFields({
  title: field.text({ label: "Title" }),
  status: field.select(
    [
      { value: "Todo", color: "#d97706" },
      { value: "Done", color: "#16a34a" },
    ],
    { label: "Status" },
  ),
  estimate: field.number({ label: "Estimate" }),
  due: field.date({ label: "Due" }),          // items hold "YYYY-MM-DD"
  urgent: field.boolean({ label: "Urgent", editable: false }),
})
```

- Five types: `text`, `number`, `date`, `select`, `boolean`. Every item has an `id`.
- A select's options carry the color used by badges, board columns, roadmap groups and (for charts) series.
- `editable: false` keeps a column read-only.
- Without hand-written fields: `fieldsFromSchema(jsonSchema)` (JSON Schema object) or `inferFields(sampleRows)` (deduces types from sample rows) in the model; with Prisma the source builds them from the zod schema (`prisma-server.md`).

## 2. Next.js (app router), client-side data

```tsx
"use client"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import type { Item } from "@/data-viewercn/model/fields"
import { ItemDetail } from "@/data-viewercn/react/detail"
import { Layouts } from "@/data-viewercn/react/layouts"
import { Toolbar } from "@/data-viewercn/react/toolbar"
import { useStoredDashboard } from "@/data-viewercn/react/use-stored-dashboard"
import { useViewState } from "@/data-viewercn/react/use-view-state"
import { DataViewer } from "@/data-viewercn/react/viewer"
import { fields } from "./fields"

// A page that reads the URL renders under Suspense, or its build fails.
export function Issues({ data }: { data: Item[] }) {
  return (
    <Suspense>
      <Viewer data={data} />
    </Suspense>
  )
}

function Viewer({ data }: { data: Item[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [value, onValueChange] = useViewState(fields, {
    search,
    navigate: (next, mode) => router[mode](next ? `${pathname}?${next}` : pathname),
  })
  const [items, setItems] = useState(data)
  const [dashboard, setDashboard] = useStoredDashboard()

  return (
    <DataViewer
      aria-label="Issues"
      fields={fields}
      items={items}
      value={value}
      onValueChange={onValueChange}
      // Without it nothing is editable. Return a string to refuse a change.
      onItemChange={(item, patch) =>
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }
    >
      <Toolbar />
      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
      <ItemDetail />
    </DataViewer>
  )
}
```

`Toolbar` carries the filter box and the View menu; `Layouts` renders the chosen layout (and the refusal alert); `ItemDetail` is the sheet that opens an item. All three read the viewer context, so they must sit inside `DataViewer`. `aria-label` names the viewer for screen readers and agents; keep it meaningful.

`useViewState` navigation: it uses `replace` for typing a filter, closing an item and landing on the default view, and `push` for everything else, so the back button steps through real changes.

## 3. Vite or any app without a router

```tsx
import { createHistoryAdapter } from "@/data-viewercn/model/url-adapter"
import { useAdapterLocation, useViewState } from "@/data-viewercn/react/use-view-state"

const adapter = createHistoryAdapter(window)   // History API; other keys of the URL are left alone
// inside the component:
const [value, onValueChange] = useViewState(fields, useAdapterLocation(adapter))
```

Keeping the items is the app's job (state, localStorage, a query library). For React Router, TanStack Router and similar: pass their search string and a navigate function to `useViewState`; the router remains the source of truth.

### One layout only

With `data-viewercn-table` (or another single item) there is no `Layouts`: render the layout's component inside `DataViewer`:

```tsx
import { TableView } from "@/data-viewercn/react/table"   // BoardView, RoadmapView, ChartView, DashboardView likewise
<DataViewer …><Toolbar /><TableView /><ItemDetail /></DataViewer>
```

`state.layout` in the URL still exists; with one layout installed the other layouts have no component, so hide the layout switch or install the aggregate. The refusal alert is rendered by `Layouts`: with a single layout, show `onItemChange` refusals yourself if you need them.

## 4. Optional parts

- `ViewHeader`, `CopyLink`, `ExportMenu`, `FullScreen`, `DashboardMenu` (`react/view-header`, `react/view-actions`): header tools you place yourself.
- `ViewTabs` + `createStorageViewStore(window.localStorage)` (`model/store`) for saved views. The store needs `window`: create it in an effect (`useEffect(() => setStore(createStorageViewStore(window.localStorage)), [])`) so the server render does not touch it. `createViewStore(backend)` lets you persist views in your own API; `createMemoryViewStore()` is for tests.
- `itemActions={(item) => <DropdownMenuItem …/>}` adds actions to the row/card menu (read in children with `useItemActions()`).
- `calendar` + `onCalendarChange` (roadmap holidays, special and disabled days), `today="YYYY-MM-DD"` (fixed date for demos and tests), `me="alice"` (what `@me` means in filters).
- `useStoredDashboard(key?)` keeps the dashboard layout in localStorage (default key `data-viewercn:dashboard`); the dashboard is not in the URL.

## 5. Editing

- Double-click a cell edits it; Esc cancels, Enter saves; F2 or typing renames in place. A select offers its options while typing.
- `onItemChange(item, patch)`: return nothing/undefined to accept; return a string (or a promise of one) to refuse; a thrown error is shown as a failed save. The refusal appears above the view (`role="alert"`, "Not saved: …") and in the detail panel next to the field.
- Board drag and roadmap bar moves also go through `onItemChange`; the calendar editor goes through `onCalendarChange`.

## 6. Common mistakes

- Creating `fields` inside a component (new object each render): define it at module level or memoize, so the viewer does not recompute.
- Putting view state in `useState` next to the router: the URL and the screen drift apart.
- Forgetting `<Suspense>` (Next build error) or forgetting the CSS import (unstyled UI).
- Passing server-sized datasets through `items`: use `useServerView` (`prisma-server.md`).
