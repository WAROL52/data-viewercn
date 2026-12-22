# Where the truth lives

Always prefer the installed code in the user's project; then these sources.

## Public documentation (French) — https://warol52.github.io/data-viewercn/

| Page | Content |
|---|---|
| `/` | live demo of the five layouts |
| `/installer/` | prerequisites, shadcn init on UI SDK, add items, styles, lint |
| `/utiliser/` | fields, first view (Next and Vite), gestures |
| `/filtrer/` | the filter syntax with clickable examples |
| `/serveur/` | Prisma adapter: read route, write route, types, guarantees, limits |
| `/personnaliser/` | step by step theme, colors, density, chart palette, language |
| `/builder/` | interactive builder: style (Vega…Rhea), colors, fonts, language, fields, start view, preset code, guide with exact commands |
| `/items/` | every registry item |

## Repository — https://github.com/WAROL52/data-viewercn (default branch `develop`)

- `README.md`: quick start. `registry.json`: items, dependencies, file lists (the source of truth for what a command installs).
- `docs/data-viewercn-design.md`: the 26 locked decisions (Q1–Q26), implementation notes (performance, keyboard, charts, roadmap, board, tabs, theming). `docs/prisma-adapter-design.md`: the server adapter. `docs/adr/`: architecture decisions (ADR 0005 imports without extension, 0007 view state option, 0008 CSS, 0009 shadcn on UI SDK, 0010 ECharts, 0011 server layer, 0012/0013 builder).
- `GLOSSARY.md`: vocabulary (view, layout, field, item, scope…). `playground/`: Next app with `/ssr`, `/csr`, `/hybrid`, and a Prisma + SQLite example. `site/examples/`: the code shown in the docs.
- Source layers: `src/model` (pure, no React), `src/core` (UI SDK primitives), `src/react` (components, CSS), `src/server` (Prisma).

## Public registry URL used by the CLI

`shadcn add WAROL52/data-viewercn/<item>` resolves items from the repo's registry on the default branch.

## UI SDK

The primitives come from `@ui-sdk/core` and `@ui-sdk/react` (pinned beta versions in the registry). Components built on them expose keyboard and agent interfaces; if a UI SDK bug blocks you, work around it and tell the user instead of filing anything.

## When docs and code disagree

The code in the user's project wins, then `registry.json`, then the design doc, then this skill. Say so and update the stale source or tell the user.
