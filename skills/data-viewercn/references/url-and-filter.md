# URL parameters and filter syntax

The state of a view is in the query string, so a view can be shared, bookmarked and driven by an agent. The schema is **versioned** (`URL_SCHEMA_VERSION`, currently 2, key `v`): links from a newer schema are ignored; never change the meaning of an existing key without bumping the version. Keys the schema does not own are left alone.

## Keys

| Key | Meaning | Example |
|---|---|---|
| `layout` | `table` (default, omitted), `board`, `roadmap`, `chart`, `dashboard` | `layout=board` |
| `q` | the filter (syntax below) | `q=status:Done -assignee:@me` |
| `sort` | `field:asc|desc`, comma separated | `sort=due:asc,title:asc` |
| `group` | group rows (table) / swimlanes (board) by a field | `group=status` |
| `closed` | collapsed groups/lanes | |
| `columns` | board columns field | `columns=status` |
| `limits`, `order`, `hidden` | board column limits, order and hidden columns | |
| `card` | fields shown on board cards | `card=priority,assignee` |
| `fields` | visible table columns | `fields=title,status` |
| `lines` | table separators: rows (default), columns, cells | |
| `slice`, `sliceValue` | Slice by field and chosen value (empty = no value) | |
| `agg` | aggregate of the sum row, e.g. `sum:estimate` (count by default) | |
| `zoom` | roadmap `day|week|month|quarter|year` (month default) | |
| `markers`, `start`, `end` | roadmap markers, start/end date fields (`-` for none) | |
| `titles=full`, `dates=1` | roadmap full titles / dates on bars | |
| `chart` | chart type: bar, stacked-bar, column, stacked-column, line, area, pie, heatmap, treemap, sunburst, sankey, calendar, radar, gauge, burnup | `chart=pie` |
| `x`, `cgroup`, `cthird` | chart axis field, group-by field, third level | |
| `y` | chart measure, e.g. `sum:estimate` | |
| `cvar` | chart variant (polar, waterfall, pareto, cumulative, multiples, bump, stream, rose, half, funnel, waffle, bubbles, totals, tree, radialTree, chord, months, ring, rings, bullet) | |
| `cflags` | chart style/options, comma separated (values, legend, percent, donut, dataTable, average, zoom, stack, gradient, smooth, background, pill, segments…) | |
| `cstats`, `csort`, `cmax`, `cbucket`, `cperiod`, `ctarget`, `cdone` | chart stats, sort, max slices, date bucket (day/week/month/quarter/year), burn-up period and done date, gauge target | |
| `item` | the item whose detail sheet is open | `item=42` |
| `view` | the saved view opened | |

A saved view stores the same parameters. Dashboard block state lives in the saved definition (localStorage), **not** in the URL. Unknown or invalid values fall back to defaults, so a bad link never breaks the page.

## Filter syntax (`q`)

Same spirit as GitHub Projects. There are no parentheses.

| Filter | Keeps |
|---|---|
| `schedule` | a word, matched at the start of a word in any text field |
| `status:Done` | a field and its value |
| `priority:P0,P1` | any of these values |
| `-status:Done` | everything but |
| `no:assignee` / `has:assignee` | without / with a value |
| `estimate:>=5`, `>`, `<`, `<=` | comparison |
| `estimate:2..5` | between two bounds, inclusive |
| `start:>2026-03` | after a day, month or year |
| `end:<@today`, `@today-7`, `@today+2w` | relative to today |
| `title:*webhook*` | `*` matches anything |
| `title:"*release notes*"` | quotes around values with spaces |
| `priority:P0 assignee:Ana` | several conditions: all of them |
| `status:Done OR priority:P0` | either |
| `assignee:@me` | the reader, when the app passes `me` |

The filter box autocompletes fields, then values; typing replaces history entries rather than pushing them. In URLs, encode spaces and special characters (`%20` or `+`, `:` may stay).

A bound that is no real day (`due:<soon`, `due:>2026-02-31`) keeps nothing. Free text looks into each value of a list on its own. Only declared fields can be named: `constructor:x` is an unknown field.

On the server, the same `q` is parsed by the core into an AST and translated to a Prisma `where` (`prisma-server.md`), with limits (100 conditions).
