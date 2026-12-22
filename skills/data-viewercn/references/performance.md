# Performance

What is already done (do not redo, do not regress):

- **Virtualization**: Table and Roadmap render only rows in view (UI SDK `createVirtualizer`); the focused row and group names stay rendered. The Board renders the first 12 cards per column, then 30 more when the end comes into view or the last card gets focus; rendered cards stay (drag and keyboard need them).
- **Cached `Intl` formatters** (`model/intl.ts`), memoized `Layouts`/`Toolbar`, stable viewer context even with inline callbacks.
- **ECharts loads only when a chart is shown.** Nothing in the first bundle pulls it for table/board/roadmap pages.
- Layout heights are written on the element, not kept in state.
- SSR: only the first 50 table rows render without JavaScript.

Measured on the public demo with Lighthouse (mobile): table ~97, board ~99, roadmap ~98, chart ~97, dashboard ~89; desktop 99–100. The dashboard (several live views) is the lowest.

## Rules when integrating

1. **Big data → server adapter** (`prisma-server.md`): filter, sort, pagination and counts run in the database; the browser only holds pages. Browser-side `items` is fine up to a few thousand rows; the demo handles ~5000 rows but that is already heavy on phones.
2. **Stable props**: define `fields` and `messages` at module level; keep `onItemChange` free to be inline (the viewer reads callbacks through a ref), but do not recreate `items` on every render (use state, a query cache or `useMemo`).
3. **Load only the layouts you need** (`data-viewercn-table` etc.) to keep the bundle small; `data-viewercn-chart` brings ECharts.
4. **Charts load late by design**: do not preload ECharts on pages without charts; render a chart layout only when its view is open.
5. **SSR the first paint** (`rendering-modes.md`) for pages where Largest Contentful Paint matters, and avoid a client-only "Loading…" wall on public pages.
6. **Do not virtualize twice** or wrap the viewer in another scroll container: it sizes itself to the remaining window height (min 16rem). Give it a parent with a definite height only if you embed it in a panel.
7. Large dashboards: each block is its own viewer; keep the number of heavy blocks (charts) per section small.

## Known trade-offs

- Browser find (Ctrl+F) cannot find rows that are not rendered (virtualization); the filter box is the search.
- On a board with swimlanes, Up arrow can stop at the last rendered card of the lane above.

## Measuring

`node scripts/lighthouse.mjs mobile after=site/out` in the repo (after `site:build` with `PAGES_BASE_PATH=/data-viewercn`) measures every demo layout; in a user's app run Lighthouse on the production build, not on dev. Compare medians of several runs: a loaded machine can lower scores by 10+ points.
