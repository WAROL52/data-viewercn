# Customization: theme, colors, style, density

Everything is plain CSS variables on top of the user's shadcn theme. The builder (https://warol52.github.io/data-viewercn/builder/) sets all of this visually with a live preview and prints the result; the manual steps are below. Paste overrides **after** the stylesheet import so they win.

## 1. Theme and dark mode: shadcn tokens

The views define no surface or text colors of their own; they read the project's shadcn tokens. Change the theme and everything follows (table, board, roadmap, charts, menus, sheets).

| Token | Colors |
|---|---|
| `--background`, `--foreground` | backgrounds, text, the gap between chart segments |
| `--muted`, `--muted-foreground` | column heads, board columns, secondary text, chart axes |
| `--border`, `--input` | cell/card/field borders, chart grid |
| `--primary`, `--primary-foreground` | roadmap bars, selection, solid buttons |
| `--ring` | keyboard focus ring |
| `--destructive` | errors, a column over its limit |

Dark mode is the project's own: give the same tokens to its dark selector (`.dark` or `prefers-color-scheme`). Check contrast in both modes (text 4.5:1, control borders 3:1).

## 2. Font and radius

`body { font-family: … }` (or `--font-sans` in a shadcn theme); charts read the container font when they draw. `--radius` drives corners (`0px` = square). Heading font for view titles: `--dv-heading-font`.

## 3. Style variables (all optional, set on `:root`)

| Variable | Changes | Fallback |
|---|---|---|
| `--dv-text` | text size of the views | element's size |
| `--dv-gap` | space between header, filters and layout | 0.75rem |
| `--dv-frame-radius` | frame of table/roadmap, board columns | 0 |
| `--dv-card-radius`, `--dv-card-padding`, `--dv-card-shadow` | board cards and dashboard blocks | `--radius`, 8px 10px, none |
| `--dv-badge-radius`, `--dv-bar-radius` | badges, roadmap bars | 999px, 6px |
| `--dv-label-weight`, `--dv-label-transform`, `--dv-label-tracking` | headers, column and group names, titles | 600, none, normal |
| `--dv-heading-font` | heading font | inherited |

The eight shadcn styles of the builder (Vega, Nova, Maia, Lyra, Mira, Luma, Sera, Rhea) are just presets of these values plus radius and density; there is no `data-dv-style` attribute. To match a shadcn style for the project's own components, the builder's guide prints the shadcn command for it.

## 4. Density

Heights are CSS properties on each layout; override them after the import:

```css
[data-slot="roadmap"] { --dv-row-height: 3.25rem; }   /* default 2.25rem */
/* header heights: --dv-head-height on [data-slot="table"] (2.375rem), board (2.75rem), roadmap (3.25rem) */
```

For anything deeper, `react/data-viewercn.css` is the user's file: edit it.

## 5. Colors of data

- **Select options**: `color` in `field.select([{ value, color }])` (Prisma: `fields.<name>.options`). Used by badges, dots, board columns, roadmap groups.
- **Chart series**: `--chart-1` … `--chart-8` (in order) and `--chart-neutral` (no value / Other). Defaults are validated for color-blindness in light and dark; if you replace them, keep adjacent colors distinguishable.
- **Gradients and zones** must be real colors (a `var()` cannot be graded), read at draw time: `--chart-heat-low/high` (heatmap, calendar), `--chart-green-low/high`, `--chart-warm-low/high` (the "green" and "warm" styles), `--chart-bad`, `--chart-warn`, `--chart-good` (gauge zones). A theme change shows at the next draw.
- **Anything else in a chart**: `ChartOptionsContext` hands the ECharts option to your function before drawing:

```tsx
import { ChartOptionsContext } from "@/data-viewercn/react/chart"

<ChartOptionsContext.Provider value={(option, model) => ({ ...option, animation: false })}>
  <Layouts … />
</ChartOptionsContext.Provider>
```

## 6. Steps for a typical request

1. Read the project's theme CSS (`:root`, `.dark`). Decide: change tokens (affects the whole app) or only data-viewercn variables.
2. Put overrides in the global CSS after the data-viewercn import.
3. Check both color modes and a chart with several series (`?layout=chart&chart=bar&x=status&cgroup=priority`).
4. Run the contrast check you have (browser tooling) and screenshot light/dark, desktop/mobile.
