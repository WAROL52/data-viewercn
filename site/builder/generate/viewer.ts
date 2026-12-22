/** The component that shows the view, written for the answers and the language. */
import { en, type MessageKey } from "../../../src/model/i18n"
import type { Layout, Project } from "../project"
import { type BuilderState, overrides, startOf } from "../state"
import { itemsFor, shippedBy } from "./items"

const VIEW: Record<Exclude<Layout, "dashboard">, [component: string, module: string]> = {
  table: ["TableView", "react/table"],
  board: ["BoardView", "react/board"],
  roadmap: ["RoadmapView", "react/roadmap"],
  chart: ["ChartView", "react/chart"],
}

/** Imports, gathered as the code is written, then listed in the order a formatter keeps them. */
function imports() {
  const modules = new Map<string, Set<string>>()
  const types = new Map<string, Set<string>>()
  const into = (map: Map<string, Set<string>>, from: string, names: string[]) =>
    map.set(from, new Set([...(map.get(from) ?? []), ...names]))
  const line = (from: string, names: Set<string>, kind: string) =>
    `import ${kind}{ ${[...names].sort((a, b) => a.localeCompare(b)).join(", ")} } from "${from}"`
  const rank = (from: string) => (from.startsWith("@/lib") ? 2 : from.startsWith("@/") ? 1 : 0)
  return {
    add: (from: string, ...names: string[]) => into(modules, from, names),
    type: (from: string, ...names: string[]) => into(types, from, names),
    ours: (module: string, ...names: string[]) => into(modules, `@/data-viewercn/${module}`, names),
    oursType: (module: string, ...names: string[]) =>
      into(types, `@/data-viewercn/${module}`, names),
    defaults: [] as string[],
    print(): string {
      const all = [
        ...[...modules].map(([from, names]) => ({ from, text: line(from, names, "") })),
        ...[...types].map(([from, names]) => ({ from, text: line(from, names, "type ") })),
        ...this.defaults.map((text) => ({ from: text.split('"')[1] as string, text })),
      ]
      return all
        .sort((a, b) => rank(a.from) - rank(b.from) || a.from.localeCompare(b.from))
        .map((entry) => entry.text)
        .join("\n")
    },
  }
}

const lines = (...parts: (string | false)[]): string => parts.filter((p) => p !== false).join("\n")

export function viewerFile(project: Project, state: BuilderState): string {
  const next = project.framework === "next"
  const server = project.prisma
  const shipped = shippedBy(itemsFor(project))
  const dashboard = project.layouts.includes("dashboard")
  const start = startOf(state).query
  const add = imports()

  add.ours("react/detail", "ItemDetail")
  add.ours("react/toolbar", "Toolbar")
  add.ours("react/viewer", "DataViewer")
  add.ours("react/use-view-state", "useViewState")

  // The language.
  const changed = overrides(state)
  const keys = (Object.keys(en) as MessageKey[]).filter((key) => key in changed)
  const own = state.locale !== "en" || keys.length > 0
  const library = project.i18n !== "none"
  const translator = library || (own && dashboard)
  const messages =
    keys.length > 0 &&
    `const messages: Partial<Messages> = {\n${keys
      .map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(changed[key])},\n`)
      .join("")}}\n`
  if (messages) add.oursType("model/i18n", "Messages")
  if (translator) add.ours("model/i18n", "createTranslator")
  if (project.i18n === "i18next") add.defaults.push('import i18n from "i18next"')
  if (project.i18n === "next-intl") add.add("next-intl", "useTranslations")
  const options = lines(
    `    locale: "${state.locale}",`,
    messages !== false && "    messages,",
    project.i18n === "i18next" &&
      "    t: (key, params) => (i18n.exists(key) ? i18n.t(key, params) : undefined),",
    project.i18n === "next-intl" &&
      "    t: (key, params) => (library.has(key) ? library(key, params) : undefined),",
  )
  const oneLine = `  const t = createTranslator({ locale: "${state.locale}"${messages ? ", messages" : ""} })`
  const t =
    translator &&
    lines(
      project.i18n === "next-intl" && '  const library = useTranslations("dataViewer")',
      library ? `  const t = createTranslator({\n${options}\n  })` : oneLine,
    )
  const languageProps = lines(
    state.locale !== "en" && `      locale="${state.locale}"`,
    messages !== false && !library && "      messages={messages}",
    library && "      t={t}",
  )

  // The layouts.
  const switcher = shipped.has("react/layouts")
  let body = ""
  const helpers: string[] = []
  if (switcher) {
    add.ours("react/layouts", "Layouts")
    body = "      <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />"
  } else if (dashboard) {
    add.ours("react/dashboard", "DashboardView")
    add.ours("react/view-body", "Sliced", "ViewBody")
    add.ours("react/viewer", "useViewer")
    add.oursType("model/dashboard", "DashboardDef")
    body = "      <Body dashboard={dashboard} onDashboardChange={setDashboard} />"
    helpers.push(`function Body({
  dashboard,
  onDashboardChange,
}: {
  dashboard: DashboardDef
  onDashboardChange: (dashboard: DashboardDef) => void
}) {
  const { state } = useViewer()
  return (
    <Sliced>
      {state.layout === "dashboard" ? (
        <DashboardView value={dashboard} onValueChange={onDashboardChange} />
      ) : (
        <ViewBody />
      )}
    </Sliced>
  )
}`)
  } else {
    const shown = project.layouts.filter((l): l is keyof typeof VIEW => l !== "dashboard")
    for (const layout of shown) add.ours(VIEW[layout][1], VIEW[layout][0])
    const [first, ...others] = shown as [keyof typeof VIEW, ...(keyof typeof VIEW)[]]
    const view = others.length > 0 ? "Body" : VIEW[first][0]
    if (others.length > 0) {
      add.ours("react/viewer", "useViewer")
      helpers.push(
        lines(
          "function Body() {",
          "  const { state } = useViewer()",
          ...others.map((l) => `  if (state.layout === "${l}") return <${VIEW[l][0]} />`),
          `  return <${VIEW[first][0]} />`,
          "}",
        ),
      )
    }
    if (project.slice) {
      add.ours("react/slice-panel", "SlicePanel")
      add.ours("react/viewer", "useViewer")
      add.type("react", "ReactNode")
      body = `      <Sliced>\n        <${view} />\n      </Sliced>`
      helpers.push(`function Sliced({ children }: { children: ReactNode }) {
  const { state } = useViewer()
  if (!state.slice) return children
  return (
    <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start">
      <SlicePanel />
      <div className="min-w-0">{children}</div>
    </div>
  )
}`)
    } else body = `      <${view} />`
  }

  // The data.
  if (dashboard) add.ours("react/use-stored-dashboard", "useStoredDashboard")
  if (translator && dashboard) add.ours("model/dashboard", "defaultDashboard")
  const stored =
    dashboard &&
    (translator
      ? `  const [dashboard, setDashboard] = useStoredDashboard("data-viewercn:dashboard", () =>
    defaultDashboard(t),
  )`
      : "  const [dashboard, setDashboard] = useStoredDashboard()")

  // The header and the saved views.
  if (project.actions) {
    add.ours("react/view-header", "ViewHeader")
    add.ours("react/view-actions", "CopyLink", "ExportMenu", "FullScreen")
    if (dashboard) add.ours("react/view-actions", "DashboardMenu")
  }
  if (project.savedViews) {
    add.ours("react/view-tabs", "ViewTabs")
    add.ours("model/store", "createStorageViewStore")
    add.oursType("model/store", "ViewStore")
    add.add("react", "useEffect", "useState")
  }
  const store =
    project.savedViews &&
    `  const [store, setStore] = useState<ViewStore>()
  // The browser's storage: once the page is there.
  useEffect(() => setStore(createStorageViewStore(window.localStorage)), [])`
  const header = lines(
    project.actions &&
      lines(
        '      <ViewHeader title="Issues">',
        "        <CopyLink />",
        '        <ExportMenu name="issues" />',
        "        <FullScreen />",
        dashboard && "        <DashboardMenu value={dashboard} onValueChange={setDashboard} />",
        "      </ViewHeader>",
      ),
    project.savedViews && "      {store ? <ViewTabs store={store} /> : null}",
  )
  const children = lines(header !== "" && header, "      <Toolbar />", body, "      <ItemDetail />")

  const view = server ? "server" : next ? "next" : "vite"
  if (next) {
    add.add("next/navigation", "usePathname", "useRouter", "useSearchParams")
    add.add("react", "Suspense", "useState")
  } else add.ours("react/use-view-state", "useAdapterLocation")
  if (!next) add.ours("model/url-adapter", "createHistoryAdapter")
  if (server) {
    add.add("@tanstack/react-query", "QueryClient", "QueryClientProvider")
    add.add("react", "useState")
    add.ours("react/use-server-view", "useServerView")
    add.oursType("model/engine", "ViewRequest", "ViewResponse")
    add.oursType("model/fields", "Fields")
  } else {
    add.add("react", "useState")
    add.oursType("model/fields", "Item")
    add.add("@/lib/fields", "fields")
  }

  const router = `  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [value, onValueChange] = useViewState(fields, {
    search,
    navigate: (next, mode) => router[mode](next ? \`\${pathname}?\${next}\` : pathname),
  })`
  if (start && next) add.add("react", "useEffect", "useState")
  const arrive = `  // A visit that asks for no view opens on this one.
  const [arrived] = useState(search)
  useEffect(() => {
    if (!arrived) router.replace(\`\${pathname}?\${START}\`)
  }, [arrived, pathname, router])`
  const location = next
    ? lines(router, start !== "" && arrive)
    : "  const [value, onValueChange] = useViewState(fields, useAdapterLocation(adapter))"
  const startLine = start !== "" && `const START = ${JSON.stringify(start)}`
  // Without a router, the address is set before anything reads it.
  const opened =
    start !== "" &&
    !next &&
    'if (!adapter.read().toString()) adapter.write(new URLSearchParams(START), "replace")'

  const data = {
    next: "  const [items, setItems] = useState(data)\n",
    vite: "  // Keeping the items is up to the app: here, in the browser.\n  const [items, setItems] = useState(() => stored(data))",
    server: "  const view = useServerView({ fields, state: value, load })",
  }[view]

  const edit = {
    next: `      // Without it nothing can be edited. Return a message to refuse a change.
      onItemChange={(item, patch) =>
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, ...patch } : i)))
      }`,
    vite: `      onItemChange={(item, patch) => {
        const next = items.map((i) => (i.id === item.id ? { ...i, ...patch } : i))
        localStorage.setItem(KEY, JSON.stringify(next))
        setItems(next)
      }}`,
    server: `      onItemChange={async (item, patch) => {
        const response = await fetch(\`/api/issues/\${item.id}\`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        })
        // A message refuses the change, and is shown to the user.
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null
          return body?.message ?? \`The server answered \${response.status}\`
        }
        // Asks the server again, so the counts and the groups follow.
        await view.refresh()
      }}`,
  }[view]

  const viewer = lines(
    server
      ? "function Viewer({ fields }: { fields: Fields }) {"
      : next
        ? "function Viewer({ data }: { data: Item[] }) {"
        : "export function Issues({ data }: { data: Item[] }) {",
    t,
    location,
    data,
    store,
    stored,
    "",
    "  return (",
    "    <DataViewer",
    '      aria-label="Issues"',
    "      fields={fields}",
    !server && "      items={items}",
    "      value={value}",
    "      onValueChange={onValueChange}",
    server && "      result={view.result}\n      pages={view.pages}",
    languageProps !== "" && languageProps,
    edit,
    "    >",
    children,
    "    </DataViewer>",
    "  )",
    "}",
  )

  const before = {
    next: `// Next renders a page that reads the URL under Suspense, or its build fails.
export function Issues({ data }: { data: Item[] }) {
  return (
    <Suspense>
      <Viewer data={data} />
    </Suspense>
  )
}`,
    vite: `// Without a router, the state of the view is in the URL through the History API.
const adapter = createHistoryAdapter(window)
${opened ? `${startLine}\n${opened}\n` : ""}
const KEY = "issues"
const stored = (fallback: Item[]): Item[] =>
  JSON.parse(localStorage.getItem(KEY) ?? "null") ?? fallback`,
    server: lines(
      `async function load(request: ViewRequest, { signal }: { signal: AbortSignal }) {
  const response = await fetch("/api/issues", {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  })
  if (!response.ok) throw new Error(\`The server answered \${response.status}\`)
  return (await response.json()) as ViewResponse
}
`,
      !next && lines("const adapter = createHistoryAdapter(window)", startLine, opened, ""),
      `// \`fields\` comes from ${next ? "the page, a server component: <Issues fields={source.fields} />" : "your server: `source.fields`"}
export function Issues({ fields }: { fields: Fields }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>`,
      next &&
        "      {/* Next renders a page that reads the URL under Suspense. */}\n      <Suspense>\n        <Viewer fields={fields} />\n      </Suspense>",
      !next && "      <Viewer fields={fields} />",
      "    </QueryClientProvider>\n  )\n}",
    ),
  }[view]

  return `${lines(
    next && '"use client"',
    add.print(),
    "",
    messages,
    next && startLine !== false && `${startLine}\n`,
    before,
    "",
    viewer,
    ...helpers.map((helper) => `\n${helper}`),
  )}\n`
}
