# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| TS5097 "An import path can only end with a '.ts' extension…" | imports with `.ts`/`.tsx` extension | import without extension; the registry files already do |
| Code does not compile, component props mismatch | shadcn initialized with Base UI (`-b base`) | re-init on UI SDK (`-b ui-sdk`) |
| Unstyled, overlapping controls | stylesheet not imported (or imported before Tailwind) | `@import "…/data-viewercn.css"` in the global CSS after Tailwind |
| Next build: "useSearchParams() should be wrapped in a suspense boundary" | page reads the URL outside `<Suspense>` | wrap the viewer in `<Suspense>` |
| Hydration mismatch | reading `window`/`localStorage` during render | read in an effect; `useAdapterLocation(adapter, serverSearch)` |
| `@/data-viewercn/...` not found | alias missing, or folder moved | check `tsconfig` paths and `components.json` aliases; folder is `src/data-viewercn` or `data-viewercn` |
| ESLint errors in copied files | template config not made for them | add the folder to `globalIgnores` |
| Nothing is editable | no `onItemChange` | add it (returning a string refuses) |
| "Not saved: …" appears | `onItemChange` returned a message or threw | intended refusal, or fix the handler/route |
| Chart empty / no colors | missing `--chart-*` in a theme that overrides them partially, or ECharts item not installed | add `data-viewercn-chart`; define all eight colors or none |
| Chart ignores a theme change | colors are read at draw time | change data/view or re-render to redraw |
| Server error "a row does not match the schema, field …" | zod type does not match the column (e.g. `z.string()` on DateTime) | `z.date()` / `z.number()` per the type table |
| Prisma 8 / install weirdness | `pnpm add -D prisma` pulled v8 candidate | pin `prisma@7` and `@prisma/client@7` |
| pnpm build scripts skipped | native packages need approval | `pnpm approve-builds` |
| Every user sees all rows | missing/incorrect `scope` | `scope` is mandatory; test with two users |
| Server cache shows another tenant's data | `queryKey` shared | include project/team id in `queryKey` |
| Filter looks ignored on the server | `RequestError` 400 (limits) or unknown field | read the `{message}`; fields not in the schema are not filterable |
| Fewer rows than items given | two items share an `id` | an `id` is one item (the last one given wins); give each its own |
| A block or a view says "couldn't be loaded" | `load` rejected (network, 4xx, 5xx) | read the request in the network panel; "Retry" asks again |
| A saved/old link changes behavior | URL schema version | keys are versioned (`v`); do not repurpose keys |
| Lint/test of the registry in the repo fails | files not listed or extension in an import | `pnpm run registry` and `pnpm run check` in the data-viewercn repo |

When something is unexplained: read the browser console, then `docs/data-viewercn-design.md` (decisions Q1–Q26) in the repo; the ADRs in `docs/adr/` explain the why.
