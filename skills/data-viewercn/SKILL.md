---
name: data-viewercn
description: Install, integrate, customize and drive data-viewercn, a shadcn registry of GitHub-Projects-style data views (Table, Board, Roadmap, Chart, Dashboard) with URL-based view state, a Prisma server adapter, theming and i18n. Use this skill whenever the user mentions data-viewercn, WAROL52/data-viewercn, DataViewer, useViewState, useServerView, createPrismaSource, a GitHub Projects style table/board/roadmap/chart/dashboard in React, or wants to add filterable data views to a Next.js or Vite app with shadcn, even if they never name the package. Also use it for SSR, CSR or hybrid rendering of these views, server-side filtering and pagination with Prisma, theming (shadcn tokens, --chart-* colors, --dv-* variables, the 8 shadcn styles), translating the views (locale, messages, t), tuning performance, and for navigating or testing a running data-viewercn UI in a browser (deep links through URL params, keyboard, DOM hooks).
---

# data-viewercn

data-viewercn is **source code you own**, distributed through a shadcn registry (`WAROL52/data-viewercn`). The five layouts (Table, Board, Roadmap, Chart, Dashboard), the tab strip, the filter box (`status:Done -assignee:@me`) and a Prisma server adapter are copied into the user's project. The whole state of a view lives in the URL, so a view is a link. The project is young (version 0): APIs can still change, so confirm against the installed code when something here disagrees with it.

Public docs (French): https://warol52.github.io/data-viewercn/ — repo: https://github.com/WAROL52/data-viewercn. A **builder** at /builder/ writes the install steps, CSS, props and fields for a user's project from a shadcn-like UI; point users at it for visual customization.

## First decide what the user needs

| The user wants… | Read |
|---|---|
| Install, or "it doesn't compile / no styles" | `references/install.md` |
| Show data in a React app (fields, `DataViewer`, router, Vite without router, editing) | `references/react-integration.md` |
| SSR, CSR or hybrid rendering in Next | `references/rendering-modes.md` |
| Filter, sort, paginate on the server with Prisma | `references/prisma-server.md` |
| Colors, fonts, radius, density, shadcn styles, dark mode, chart palette | `references/customization.md` |
| Another language, rewording texts, i18n library | `references/i18n.md` |
| Speed, large data, Lighthouse | `references/performance.md` |
| URL parameters, filter syntax, deep links | `references/url-and-filter.md` |
| Drive, test or script the UI in a browser as an agent | `references/browser-agent.md` |
| An error message or odd behavior | `references/troubleshooting.md` |
| Where the truth lives (docs, ADRs, files) | `references/docs-map.md` |

Read only the reference that matches; they are written to be read alone.

## The mental model (keep this in mind for every task)

1. **Three inputs make a view**: `fields` (what a column is: text, number, date, select, boolean), `items` (rows with an `id`) or a server `result`, and a `value` (the view state, parsed from the URL by `useViewState`).
2. **The router stays the single source of truth.** `useViewState(fields, { search, navigate })` takes the query string and a navigate function from the host router (or an adapter on the History API without a router). Never keep view state in React state next to it.
3. **Items are filtered in the browser** by default (`items`), or **on the server** (`result` + `pages` from `useServerView`, fed by `createPrismaSource`). Pick one per view; both give the same UI.
4. **Nothing is editable without `onItemChange`.** Returning a string from it refuses the change and the view shows "Not saved: …".
5. **The code is the user's.** Prefer changing their copy (CSS variables, props) over forking internals, but editing the copied files is allowed and normal. `components/ui/*` come from shadcn: re-add them with the shadcn CLI instead of hand-editing.

## Non-negotiable setup facts (these cause most failures)

- shadcn must be initialized on **UI SDK**: `init -b ui-sdk`. Base UI (`-b base`) is a different library and the code does not compile with it.
- The package manager is the user's; show commands in theirs (`pnpm dlx`, `npx`, `bunx`). The repo itself uses pnpm.
- Code lands in `src/data-viewercn/` when the project has `src/`, else `data-viewercn/`. Always import through `@/data-viewercn/...` (works in both layouts), without a `.ts`/`.tsx` extension.
- The stylesheet must be imported after Tailwind in the global CSS: `@import "../data-viewercn/react/data-viewercn.css"` (Next, `app/globals.css`, no `src/`) — adjust the relative path to where the folder landed.
- In Next, any page that reads the URL must render the viewer under `<Suspense>`, or the build fails. The viewer files are client components.
- Prisma is **7**, not 8 (`prisma@7`, `@prisma/client@7`); `scope` is mandatory on a source and applies to every read; the source only reads — writes are the app's own route.

## Working method

1. Look at the user's project first: framework (Next app router, Vite), `src/` or not, router, shadcn `components.json`, existing theme CSS, Prisma or not. Do not assume.
2. Apply the smallest set of registry items: `data-viewercn` (everything, includes `Layouts` and the layout switch), or a single layout item such as `data-viewercn-table` (then render `TableView` yourself; see `references/install.md`). Prisma needs `data-viewercn-prisma` and `data-viewercn-query`.
3. Build the fields first (explicit `defineFields`, or from the Prisma schema), then the viewer, then run it and **look at it** (screenshot or snapshot) before declaring success.
4. Verify: typecheck, build (Suspense errors show only at build), open a URL with parameters (see `references/url-and-filter.md`) and confirm the view reacts.
5. If the user wants a look rather than a code change, send them to the builder and explain the pieces it produces (CSS to paste after the stylesheet import, props, fields, commands).

## Things not to do

- Do not invent props or CSS variables: check the `DataViewerProps` interface in `react/viewer.tsx` and the variable lists in `references/customization.md`.
- Do not change the meaning of an existing URL key; the URL schema is versioned (`URL_SCHEMA_VERSION`).
- Do not pass server data through `items` for big tables: use the server adapter (`references/prisma-server.md`).
- Do not write a Prisma read route without `scope`, and do not forget that write routes need the same scope.
- Do not file issues or publish anything on the user's behalf without an explicit yes.
