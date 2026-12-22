# Driving a data-viewercn UI from a browser (agent guide)

The UI is built so an agent can read and operate it without guessing: every view is a **link**, controls have accessible names, and the keyboard reaches everything. Facts below were checked against the public demo (https://warol52.github.io/data-viewercn/ — the demo section is the `Issues` region; add `#demo`).

## 1. Prefer deep links to clicking

The whole view state is in the URL (`url-and-filter.md`). Set it directly instead of operating menus:

- `?layout=board&group=status` — board by status. `?layout=roadmap&zoom=week`. `?layout=chart&chart=bar&x=status`. `?layout=dashboard`.
- `?q=status:Done -assignee:@me&sort=estimate:desc` — filter and sort.
- `?item=<id>` opens an item's detail sheet.
Navigate by changing the URL (`open <url>`); the viewer parses it on load and on back/forward. Reading the URL after a gesture tells you what state the UI is in.

## 2. What the accessibility tree shows

- The viewer is a `region` named by the app's `aria-label` (e.g. "Issues"); DOM hook `section[data-slot="viewer"]`.
- Header actions are buttons: "Copy link", "Export", "Full screen", "New view", "View".
- The filter is a `combobox` named "Search and filter" (type a query, Enter applies; it offers suggestions: fields, then values). A `group` "N results" with a "Clear all" button shows the active result count.
- Tabs of saved views: `role="tablist"`/`tab`.
- Table: `grid` with `columnheader` "Sort by <Field>" (click sorts; each has a "<Field> column options" button; Alt+ArrowDown opens it), `row`, `gridcell`. The grid has a single tab stop: Tab enters it, arrows move.
- Group headers in the table are grid cells: Enter/Space toggles, Left closes, Right opens, with Shift acts on all groups.
- Board: columns with name, count and "…" menu; cards are focusable.
- Roadmap: toolbar with Markers, Sort, Date fields, zoom, "Today", previous/next arrows; bars are focusable.
- Chart: a title that says what is drawn ("Count of items by Priority") and a "Configure" menu; the drawing is `[data-slot="chart-drawing"]`, marks `[data-slot="chart-mark"]`; a data table option (`cflags=dataTable`) gives the numbers as text.
- Refusals and board announcements are `role="alert"`/`status`; a refused edit shows "Not saved: …" in `[data-slot="dv-refusal"]`.

Useful DOM hooks: `dv-toolbar`, `dv-header`, `table`, `table-row`, `table-cell`, `roadmap`, `dv-dashboard-grid`, `dv-dashboard-cell`, `dv-detail-nav`, `dv-pages` (load-more status).

## 3. Keyboard

| Where | Keys |
|---|---|
| Table | arrows move between cells; Enter on a title opens the item; double-click or F2/typing edits; Esc cancels, Enter saves; Alt+ArrowDown on a header opens its menu |
| Board card | Space grabs, arrows move, Space drops; Enter opens; Shift+F10 opens the item menu |
| Board column header | Space grab, arrows, Space drop (reorder) |
| Roadmap bar | Left/Right move it in time, Up/Down change its group, Enter opens |
| Roadmap markers | one tab stop, arrows move between markers |
| Dashboard (edit mode) | Space on a block/section handle grabs, arrows move, Space drops |
| Sunburst / Sankey | arrows traverse a level and switch level; Home/End go to the ends |

## 4. Reading data from the page

- Do not scrape only the visible rows: tables and roadmaps **virtualize** (only rows in view exist in the DOM) and boards reveal cards progressively. Use the "N results" count and scroll, or better, change the URL (`q`, `group`) to make the interesting rows fit, or use `?item=<id>`.
- For aggregate numbers use a chart with `cflags=dataTable`, or the group header badges (count and breakdown).
- Dates in items are `YYYY-MM-DD`; roadmap "today" can be fixed by the host (`today` prop) in demos and tests.

## 5. A reliable verification loop

1. Open the URL for the state you want (`?layout=…&q=…`).
2. Wait for the region named by the app (`Issues`) and the toolbar.
3. Snapshot (accessibility tree) to read counts and names; screenshot to check the look.
4. Act through accessible names (click the "Sort by Estimate" column header; type in "Search and filter"); re-read the URL to confirm the state changed as expected.
5. Check the browser console for errors (hydration, missing CSS import show up here).

Test at a narrow width (390 px): the table scrolls horizontally with the title column pinned; the builder's sidebar becomes a drawer.

## 6. Pitfalls for agents

- Clicking a value in a select column adds its filter and clicking again removes it; this changes `q`.
- Unsaved view changes prompt Save / Don't save / Cancel before switching tabs: handle the dialog.
- The first render of a CSR page shows "Loading…"; wait for the region.
- Ctrl+F cannot find rows that are not rendered (virtualization); search through the filter box.
