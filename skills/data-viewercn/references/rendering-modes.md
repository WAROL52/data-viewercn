# SSR, CSR and hybrid (Next app router)

The repo's playground (`playground/app/{ssr,csr,hybrid}`) is the reference implementation of the three modes with one shared client component (`playground/app/viewer.tsx`).

## The three modes

| Mode | What renders on the server | Data | Use when |
|---|---|---|---|
| **SSR** | The page for the URL it received: `useViewState` gets the request's `search`, so the first HTML already shows the right layout, filter and sort | Passed from a server component as props; read-only unless you add `onItemChange` | Shareable links that must look right before JavaScript loads, SEO, no layout flash |
| **CSR** | Nothing (a "Loading…" placeholder) | Loaded in the browser | Authenticated app areas, data only the browser can reach, localStorage-backed demos |
| **Hybrid** | Like SSR for the first paint | The client takes over: edits kept in state, or server fetches through `useServerView` (`prisma-server.md`; rows then arrive after hydration) | The usual production setup: fast first paint, then full interactivity and server-side filtering |

## Pattern

Server component (page) loads data, client component renders the viewer:

```tsx
// app/issues/page.tsx  (server component)
import { Suspense } from "react"
import { fields } from "./fields"
import { Viewer } from "./viewer"
import { loadIssues } from "@/lib/issues"

export const dynamic = "force-dynamic"   // data depends on the request / user

export default async function Page() {
  const items = await loadIssues()
  return (
    <Suspense>
      <Viewer fields={fields} data={items} />
    </Suspense>
  )
}
```

```tsx
// app/issues/viewer.tsx  ("use client"): same component as react-integration.md
```

CSR variant: keep the `mounted` guard so nothing renders on the server:

```tsx
const [mounted, setMounted] = useState(false)
useEffect(() => setMounted(true), [])
if (!mounted) return <p>Loading…</p>
```

## Rules that keep SSR and hydration correct

- Everything that reads the URL sits under `<Suspense>` (build error otherwise).
- Anything touching `window`/`localStorage` (view store, `useStoredDashboard`) must wait for the browser: `useStoredDashboard` already reads storage in an effect, so server and browser render the same first. Do the same for your own stores.
- Without a router, `useAdapterLocation(adapter, serverSearch)` accepts the request's search string as its server snapshot, so the first server render still matches the URL.
- Items passed from a server component must be serializable (plain objects, dates as `YYYY-MM-DD` strings).
- On the server and without JavaScript the table renders only its first 50 rows; the full virtualized table starts after hydration. Charts are client-only (ECharts loads when a chart is displayed).
- Pass `fields` from the server (`source.fields` when you use the Prisma source) so client and server agree on column definitions.
- Make mutations explicit: SSR read-only mode = omit `onItemChange`.

## Choosing quickly

- Small data, public page, links shared a lot → SSR with props.
- Private data or big tables → hybrid with the Prisma adapter: the server component renders the page shell for the URL, `useServerView` fetches rows, filter, sort, pages and counts from the browser (rows are not in the first HTML; see `prisma-server.md`).
- Prototype with localStorage → CSR.
