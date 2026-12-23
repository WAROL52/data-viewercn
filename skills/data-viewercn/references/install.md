# Install data-viewercn

## Prerequisites

- A React project (Next.js app router or Vite) with the `@/` alias and Tailwind.
- shadcn initialized **on UI SDK**. Check `components.json`; if shadcn was initialized with Base UI (`-b base`) the copied code will not compile (different library, different component APIs).

```bash
# existing Next or Vite project
pnpm dlx shadcn@latest init -b ui-sdk -p nova
# or a new Vite project, ready to use
pnpm dlx shadcn@latest init -t vite -n my-app -b ui-sdk -p nova
```

`-p` is a shadcn preset (style/colors); any preset works. Use `npx shadcn@latest` / `bunx --bun shadcn@latest` for other package managers. For a Vite project, `-n` names the app.

## Add the code

```bash
# everything: five layouts, tabs, actions, slice panel, styles
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn
# or one layout
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-table
```

Items (from `registry.json`; always re-read it for the current list): `data-viewercn-model` (pure model, always pulled in), `-react` (the viewer, toolbar, detail panel, shared UI; prints the install notes once), `-styles`, `-table`, `-board`, `-roadmap`, `-chart` (adds `echarts`), `-dashboard`, `-slice-panel`, `-actions` (copy link, export, tabs actions), `-query` (TanStack Query hook for the server), `-prisma` (server adapter, needs `zod`), and the aggregate `data-viewercn`.

**One layout only**: `data-viewercn-table` (or `-board`, `-roadmap`, `-chart`, `-dashboard`) gives that layout's component (`TableView`, `BoardView`, `RoadmapView`, `ChartView`, `DashboardView`) on top of `data-viewercn-react` (viewer, toolbar, detail panel). `Layouts` (the switch between layouts, which also shows the refusal alert) and `react/index.ts` only come with the aggregate `data-viewercn`. So a single-layout page renders `<Toolbar /><TableView /><ItemDetail />` directly; choose the aggregate when users must switch layouts or tabs.

Items bring their npm dependencies (`@ui-sdk/core`, `@ui-sdk/react`, `lucide-react`, `class-variance-authority`…) and the shadcn components they use (button, dropdown-menu, sheet, dialog, tabs…). Accept the CLI prompts; do not install those by hand.

## Where the files land

`src/data-viewercn/{model,react,server}/` if the project has `src/`; otherwise `data-viewercn/` at the root. Import with `@/data-viewercn/...` in both cases, **without** a `.ts`/`.tsx` extension (Next does not enable `allowImportingTsExtensions`).

## Import the stylesheet

Once, in the global CSS, after the Tailwind import:

```css
/* Next, no src/:  app/globals.css */
@import "../data-viewercn/react/data-viewercn.css";
/* Next with src/: src/app/globals.css */
@import "../data-viewercn/react/data-viewercn.css";
/* Vite: src/index.css */
@import "./data-viewercn/react/data-viewercn.css";
```

Compute the relative path from the CSS file to the real folder. A missing import shows as unstyled, overlapping controls.

## Lint

The copied code was not written for the template's ESLint config. Ignore it rather than editing it:

```ts
// Vite (eslint.config.js)
globalIgnores(["dist", "src/data-viewercn"])
// Next (eslint.config.mjs)
globalIgnores([".next/**", "out/**", "src/data-viewercn/**"])
```

## Verify

1. `pnpm exec tsc --noEmit` (or the project's typecheck): errors about `.tsx` extensions or missing `@ui-sdk` mean wrong shadcn base or a wrong alias.
2. `pnpm build` (Next): "useSearchParams() should be wrapped in a suspense boundary" means the page lacks `<Suspense>` (see `react-integration.md`).
3. Run the app and look at the page; see `browser-agent.md`.

## A package of its own, in a monorepo

Use it when the application's shadcn is on Base UI or Radix (leave it alone), or to keep the views apart. Tested end to end by `scripts/install/monorepo.mjs` (Next + Base UI app, `packages/data-views` on UI SDK, Hono + Prisma PostgreSQL server); copy its `package.json`, `components.json` and `tsconfig.json`, or take the builder's "isolated package" answer.

- Aliases carry the package's name (`@acme/data-views/components/ui`, `.../lib/utils`), **never `@/`**: the app compiles the package's sources, where `@/` means the app. The shadcn CLI rewrites data-viewercn's imports to those aliases.
- `cd packages/data-views`, then `shadcn add` the items. Import between your own files by relative path.
- `src/styles.css`: `@import "./data-viewercn/react/data-viewercn.css";` then `@source "./";`. The app's global CSS: `@import "@acme/data-views/styles.css";` (Tailwind 4 does not scan a neighbor package otherwise).
- Next: `transpilePackages: ["@acme/data-views"]`; the package depends on `next` if its view reads the router.
- A view inside the app's Base UI/Radix dialog: one Escape closes the view's menu **and** the dialog. Use `keepsEscape` from `react/popups`: `onOpenChange={(open, details) => { if (!keepsEscape(details)) setOpen(open) }}`. Radix has no `details`: call `event.preventDefault()` in `onEscapeKeyDown` while a popup of the view is open.

## Prefer the builder for a first setup

https://warol52.github.io/data-viewercn/builder/ writes the commands and files for the user's exact case (Next or Vite, `src/` or not, Prisma or not, package manager, layouts wanted) and can start from the user's existing theme. When a user has no strong constraints, suggest it, then apply what it prints.
