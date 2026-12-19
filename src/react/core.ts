"use client"
/** React adapter, common part (Q1, Q8, Q25, Q26): context, toolbar, slice panel, item detail. */
import {
  type ChangeEvent,
  createContext,
  createElement,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from "react"
import type { DashboardDef } from "../core/dashboard.ts"
import {
  type Capabilities,
  clampState,
  clientCapabilities,
  runView,
  sliceValues,
  type ViewResult,
} from "../core/engine.ts"
import {
  type FieldDef,
  type Fields,
  fieldLabel,
  type Item,
  optionLabel,
  type SelectOption,
  valueKey,
} from "../core/fields.ts"
import {
  createTranslator,
  formatDate,
  formatNumber,
  type MessageKey,
  type MessageParams,
  type Messages,
  type Translator,
} from "../core/i18n.ts"
import { tokenizeQuery } from "../core/query.ts"
import {
  LAYOUTS,
  type Layout,
  parseState,
  type SortRule,
  serializeState,
  type ViewState,
} from "../core/state.ts"

type Props = object | null
export const h = createElement as unknown as (
  type: unknown,
  props?: Props,
  ...children: ReactNode[]
) => ReactElement

export interface ItemAction {
  id: string
  label: string
  icon?: ReactNode
  group?: string
  danger?: boolean
  visible?(item: Item): boolean
  disabled?(item: Item): boolean
  onSelect(item: Item): void
}
export interface DetailConfig {
  mode: "sheet" | "dialog" | "none"
  side?: "left" | "right"
  render?(item: Item, ctx: ViewerContext): ReactNode
  onOpen?(item: Item): void
}
export interface Renderers {
  /** By field key, then by field type. */
  cell?: Record<string, (value: unknown, item: Item) => ReactNode>
  card?(item: Item, ctx: ViewerContext): ReactNode
  bar?(item: Item, ctx: ViewerContext): ReactNode
}

export interface ViewerContext {
  fields: Fields
  state: ViewState
  result: ViewResult
  items: Item[]
  capabilities: Capabilities
  t: Translator
  locale: string
  today: string
  basePath: string
  interactive: boolean
  /** True when `onItemChange` is set: cells and cards can edit. */
  editable: boolean
  setState(next: ViewState, mode?: "push" | "replace"): void
  hrefFor(next: ViewState): string
  commit(item: Item, patch: Record<string, unknown>): void
  openItem(item: Item): void
  actions: ItemAction[]
  detail: DetailConfig
  renderers: Renderers
  dashboard: DashboardDef | undefined
  setDashboard: ((def: DashboardDef) => void) | undefined
}

const Context = createContext<ViewerContext | null>(null)
export function useViewer(): ViewerContext {
  const ctx = useContext(Context)
  if (!ctx) throw new Error("useViewer must be used inside <DataViewer>")
  return ctx
}

const idOf = (item: Item): string => String(item.id)
const plainClick = (e: MouseEvent): boolean =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0)

/** A link that works without JavaScript and updates the state in place with it. */
export function StateLink(props: {
  next: ViewState
  children?: ReactNode
  className?: string
  title?: string
  current?: boolean
  mode?: "push" | "replace"
}): ReactElement {
  const ctx = useViewer()
  return h(
    "a",
    {
      href: ctx.hrefFor(props.next),
      className: props.className,
      title: props.title,
      "aria-current": props.current ? "true" : undefined,
      onClick: (e: MouseEvent) => {
        if (!ctx.interactive || !plainClick(e)) return
        e.preventDefault()
        ctx.setState(props.next, props.mode)
      },
    },
    props.children,
  )
}

/** Opens the item in the detail panel (or hands it to `detail.onOpen` when the mode is "none"). */
export function ItemLink(props: { item: Item; children?: ReactNode }): ReactElement {
  const ctx = useViewer()
  return h(
    "a",
    {
      href: ctx.hrefFor({ ...ctx.state, item: idOf(props.item) }),
      "data-item": idOf(props.item),
      onClick: (e: MouseEvent) => {
        if (!plainClick(e) || !(ctx.interactive || ctx.detail.mode === "none")) return
        e.preventDefault()
        ctx.openItem(props.item)
      },
    },
    props.children,
  )
}

/** Form values to a state. Form field names are the URL keys, so GET and JS agree. */
export function stateFromForm(form: HTMLFormElement, ctx: ViewerContext): ViewState {
  const params = new URLSearchParams()
  for (const [k, v] of new FormData(form)) if (typeof v === "string") params.append(k, v)
  const next = parseState(params, ctx.fields)
  if (next.slice !== ctx.state.slice) next.sliceValue = undefined
  return clampState(next, ctx.capabilities)
}

/** A GET form that carries the rest of the state in hidden inputs. */
export function StateForm(props: {
  owned: string[]
  children?: ReactNode
  className?: string
  live?: boolean
  label?: string
}): ReactElement {
  const ctx = useViewer()
  const hidden = [...serializeState(ctx.state)].filter(([k]) => !props.owned.includes(k))
  const apply = (form: HTMLFormElement): void => ctx.setState(stateFromForm(form, ctx))
  return h(
    "form",
    {
      method: "get",
      action: ctx.basePath || undefined,
      className: props.className,
      "aria-label": props.label,
      key: serializeState(ctx.state).toString(),
      onSubmit: (e: FormEvent<HTMLFormElement>) => {
        if (!ctx.interactive) return
        e.preventDefault()
        apply(e.currentTarget)
      },
      onChange: (e: ChangeEvent<HTMLFormElement>) => {
        const target = e.target as unknown as HTMLElement
        if (ctx.interactive && props.live && target.tagName !== "INPUT") apply(e.currentTarget)
      },
    },
    ...hidden.map(([k, v], i) =>
      h("input", { key: `${k}${i}`, type: "hidden", name: k, value: v }),
    ),
    props.children,
  )
}

export function formatAggregate(ctx: ViewerContext, value: number | string | null): string {
  if (value === null) return "–"
  return typeof value === "number" ? formatNumber(value, ctx.locale) : formatDate(value, ctx.locale)
}

export function cellText(ctx: ViewerContext, key: string, item: Item): string {
  const def = ctx.fields[key]
  const k = valueKey(def, item[key])
  if (k === "") return ""
  if (def?.type === "select") return optionLabel(def, k)
  if (def?.type === "number") return formatNumber(Number(k), ctx.locale)
  if (def?.type === "date") return formatDate(k, ctx.locale)
  if (def?.type === "boolean") return k === "true" ? "✓" : "✗"
  return k
}

export function isEditable(ctx: ViewerContext, key: string): boolean {
  return Boolean(ctx.editable && ctx.fields[key] && ctx.fields[key]?.editable !== false)
}

/** A cell for display: custom renderer by field, then by type, then the default. */
export function CellValue(props: { field: string; item: Item }): ReactElement {
  const ctx = useViewer()
  const def = ctx.fields[props.field]
  const custom =
    ctx.renderers.cell?.[props.field] ?? (def ? ctx.renderers.cell?.[def.type] : undefined)
  if (custom)
    return h("span", { className: "dv-cell" }, custom(props.item[props.field], props.item))
  const text = cellText(ctx, props.field, props.item)
  const color =
    def?.type === "select"
      ? def.options?.find((o) => o.value === valueKey(def, props.item[props.field]))?.color
      : undefined
  return h(
    "span",
    {
      className: "dv-cell",
      "data-type": def?.type,
      style: color ? { "--dv-color": color } : undefined,
    },
    text || h("span", { className: "dv-empty" }, ctx.t("common.noValue")),
  )
}

function parseInput(def: FieldDef, raw: string): unknown {
  if (raw === "") return null
  return def.type === "number" ? Number(raw) : raw
}

/** Display, and (when `onItemChange` is set) inline editing by field type. */
export function EditableCell(props: { field: string; item: Item }): ReactElement {
  const ctx = useViewer()
  const [editing, setEditing] = useState(false)
  const def = ctx.fields[props.field] as FieldDef
  if (!isEditable(ctx, props.field)) return h(CellValue, props)
  const label = ctx.t("common.edit", { field: fieldLabel(props.field, def) })
  const value = valueKey(def, props.item[props.field])
  const done = (): void => setEditing(false)
  if (def.type === "boolean") {
    return h("input", {
      type: "checkbox",
      "aria-label": label,
      checked: value === "true",
      onChange: (e: ChangeEvent<HTMLInputElement>) =>
        ctx.commit(props.item, { [props.field]: e.target.checked }),
    })
  }
  if (def.type === "select") {
    return h(
      "select",
      {
        "aria-label": label,
        value,
        onChange: (e: ChangeEvent<HTMLSelectElement>) =>
          ctx.commit(props.item, { [props.field]: parseInput(def, e.target.value) }),
      },
      h("option", { value: "" }, ctx.t("common.noValue")),
      ...(def.options as SelectOption[]).map((o) =>
        h("option", { key: o.value, value: o.value }, o.label ?? o.value),
      ),
    )
  }
  if (!editing) {
    return h(
      "button",
      {
        type: "button",
        className: "dv-edit",
        "aria-label": label,
        onClick: () => setEditing(true),
      },
      h(CellValue, props),
    )
  }
  return h("input", {
    autoFocus: true,
    "aria-label": label,
    type: def.type === "number" ? "number" : def.type === "date" ? "date" : "text",
    defaultValue: value,
    onBlur: (e: ChangeEvent<HTMLInputElement>) => {
      if (e.target.value !== value)
        ctx.commit(props.item, { [props.field]: parseInput(def, e.target.value) })
      done()
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") done()
      if (e.key === "Enter") e.currentTarget.blur()
    },
  })
}

/** The "..." menu of item actions (Q25). Renders nothing when no action is visible for the item. */
export function ActionsMenu(props: { item: Item }): ReactElement | null {
  const ctx = useViewer()
  const actions = ctx.actions.filter((a) => a.visible?.(props.item) ?? true)
  if (actions.length === 0) return null
  return h(
    "details",
    { className: "dv-menu" },
    h("summary", { "aria-label": ctx.t("common.actions") }, "⋯"),
    h(
      "ul",
      { role: "menu" },
      ...actions.map((a) =>
        h(
          "li",
          { key: a.id, role: "none", "data-group": a.group },
          h(
            "button",
            {
              type: "button",
              role: "menuitem",
              "data-danger": a.danger ? "true" : undefined,
              disabled: a.disabled?.(props.item) ?? false,
              onClick: () => a.onSelect(props.item),
            },
            a.icon,
            a.label,
          ),
        ),
      ),
    ),
  )
}

const SORT_SLOTS = 3
const numericFields = (fields: Fields): string[] =>
  Object.keys(fields).filter((k) => fields[k]?.type === "number")
const select = (
  name: string,
  label: string,
  value: string,
  options: [string, string][],
  key?: string,
): ReactElement =>
  h(
    "label",
    { className: "dv-field", key: key ?? name },
    h("span", null, label),
    h(
      "select",
      { name, defaultValue: value },
      ...options.map(([v, l]) => h("option", { key: v, value: v }, l)),
    ),
  )

/** Search chips, sort, group, columns, slice and aggregate. One GET form, so it works without JS. */
export function Toolbar(): ReactElement {
  const ctx = useViewer()
  const { state, fields, t } = ctx
  const keys = Object.keys(fields)
  const fieldOptions = (filter?: (d: FieldDef) => boolean): [string, string][] =>
    keys
      .filter((k) => !filter || filter(fields[k] as FieldDef))
      .map((k) => [k, fieldLabel(k, fields[k])])
  const none: [string, string] = ["", t("toolbar.none")]
  const tokens = tokenizeQuery(state.q)
  const sortOptions: [string, string][] = [
    none,
    ...keys.flatMap((k): [string, string][] => [
      [`${k}:asc`, `${fieldLabel(k, fields[k])} (${t("toolbar.asc")})`],
      [`${k}:desc`, `${fieldLabel(k, fields[k])} (${t("toolbar.desc")})`],
    ]),
  ]
  const slots = Math.min(SORT_SLOTS, ctx.capabilities.maxSortFields)
  const sortValue = (i: number): string =>
    state.sort[i] ? `${(state.sort[i] as SortRule).field}:${(state.sort[i] as SortRule).dir}` : ""
  const aggOptions: [string, string][] = [
    ["count", t("agg.count")],
    ...ctx.capabilities.aggregates
      .filter((o) => o !== "count")
      .flatMap((op) =>
        numericFields(fields).map((k): [string, string] => [
          `${op}:${k}`,
          `${t(`agg.${op}` as MessageKey)} · ${fieldLabel(k, fields[k])}`,
        ]),
      ),
  ]
  const aggValue = state.aggregate.field
    ? `${state.aggregate.op}:${state.aggregate.field}`
    : "count"

  return h(
    "div",
    { className: "dv-toolbar" },
    h(
      "nav",
      { className: "dv-layouts", "aria-label": "Layout" },
      ...LAYOUTS.map((l: Layout) =>
        h(
          StateLink,
          {
            key: l,
            next: { ...state, layout: l },
            current: state.layout === l,
            className: "dv-layout",
          },
          t(`layout.${l}` as MessageKey),
        ),
      ),
    ),
    h(
      StateForm,
      {
        owned: ["q", "sort", "group", "columns", "slice", "agg"],
        className: "dv-controls",
        label: t("search.label"),
        live: true,
      },
      h(
        "div",
        { className: "dv-search" },
        h("input", {
          type: "search",
          name: "q",
          defaultValue: state.q,
          placeholder: t("search.placeholder"),
          "aria-label": t("search.label"),
        }),
        ...tokens.map((tok, i) =>
          h(
            "span",
            { key: `${tok}${i}`, className: "dv-chip" },
            tok,
            h(
              StateLink,
              {
                next: { ...state, q: tokens.filter((_, j) => j !== i).join(" ") },
                title: t("search.remove", { text: tok }),
              },
              "×",
            ),
          ),
        ),
        tokens.length
          ? h(StateLink, { next: { ...state, q: "" }, className: "dv-clear" }, t("search.clear"))
          : null,
      ),
      ...Array.from({ length: slots }, (_, i) =>
        select("sort", t("toolbar.sortBy"), sortValue(i), sortOptions, `sort${i}`),
      ),
      ctx.capabilities.group
        ? select("group", t("toolbar.group"), state.group ?? "", [none, ...fieldOptions()])
        : null,
      state.layout === "board"
        ? select("columns", t("toolbar.columns"), state.columns ?? "", [
            none,
            ...fieldOptions((d) => d.type === "select"),
          ])
        : null,
      ctx.capabilities.group
        ? select("slice", t("toolbar.slice"), state.slice ?? "", [none, ...fieldOptions()])
        : null,
      aggOptions.length > 1 ? select("agg", t("toolbar.aggregate"), aggValue, aggOptions) : null,
      h("button", { type: "submit" }, t("common.apply")),
    ),
  )
}

/** The slice panel (Q15): values of a field with counts. */
export function SlicePanel(): ReactElement | null {
  const ctx = useViewer()
  const [showEmpty, setShowEmpty] = useState(false)
  const key = ctx.state.slice
  if (!key) return null
  const values = sliceValues(ctx.result.filtered, ctx.fields, key).filter(
    (v) => showEmpty || v.count > 0,
  )
  return h(
    "aside",
    { className: "dv-slice", "aria-label": ctx.t("toolbar.slice") },
    h("h3", null, fieldLabel(key, ctx.fields[key])),
    h(
      "ul",
      null,
      ...values.map((v) =>
        h(
          "li",
          { key: v.value },
          h(
            StateLink,
            {
              next: { ...ctx.state, sliceValue: v.value },
              current: ctx.state.sliceValue === v.value,
            },
            v.label || ctx.t("common.noValue"),
            h("span", { className: "dv-count" }, String(v.count)),
          ),
        ),
      ),
    ),
    h(
      "label",
      null,
      h("input", {
        type: "checkbox",
        checked: showEmpty,
        onChange: () => setShowEmpty(!showEmpty),
      }),
      ctx.t("common.showEmpty"),
    ),
  )
}

/** The item detail panel (Q26): an accessible shell, content by the developer or a default one. */
export function ItemDetail(): ReactElement | null {
  const ctx = useViewer()
  const { state, detail } = ctx
  if (!state.item || detail.mode === "none") return null
  const list = ctx.result.items
  const index = list.findIndex((i) => idOf(i) === state.item)
  const item = list[index]
  if (!item) return null
  const nav = (to: Item | undefined, label: string): ReactElement | null =>
    to ? h(StateLink, { next: { ...state, item: idOf(to) }, mode: "replace" }, label) : null
  const body = detail.render
    ? detail.render(item, ctx)
    : h(
        "dl",
        null,
        ...Object.keys(ctx.fields).flatMap((k) => [
          h("dt", { key: `${k}t` }, fieldLabel(k, ctx.fields[k])),
          h("dd", { key: `${k}d` }, h(EditableCell, { field: k, item })),
        ]),
      )
  return h(
    "aside",
    {
      role: "dialog",
      "aria-modal": detail.mode === "dialog" ? "true" : undefined,
      "aria-label": cellText(ctx, Object.keys(ctx.fields)[0] ?? "id", item) || idOf(item),
      className: `dv-detail dv-${detail.mode}`,
      "data-side": detail.side ?? "right",
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Escape") ctx.setState({ ...state, item: undefined }, "replace")
      },
    },
    h(
      "header",
      null,
      nav(list[index - 1], ctx.t("detail.prev")),
      nav(list[index + 1], ctx.t("detail.next")),
      h(StateLink, { next: { ...state, item: undefined }, title: ctx.t("common.close") }, "×"),
    ),
    h("div", { className: "dv-detail-body" }, body),
  )
}

export interface DataViewerProps {
  fields: Fields
  data?: Item[]
  /** Server mode: the result of `resolveView`, computed on the server. */
  result?: ViewResult
  state: ViewState
  /** Called on every state change. Without it the viewer is read-only and navigates with plain links. */
  onStateChange?(next: ViewState, mode?: "push" | "replace"): void
  basePath?: string
  layouts: Partial<Record<Layout, () => ReactElement | null>>
  locale?: string
  messages?: Partial<Messages>
  t?: (key: MessageKey, params?: MessageParams) => string | undefined
  today?: string
  capabilities?: Capabilities
  onItemChange?(item: Item, patch: Record<string, unknown>): void | Promise<void>
  actions?: ItemAction[]
  detail?: DetailConfig
  renderers?: Renderers
  dashboard?: DashboardDef
  onDashboardChange?(def: DashboardDef): void
  slicePanel?: boolean
  className?: string
  children?: ReactNode
}

export function DataViewer(props: DataViewerProps): ReactElement {
  const { fields, state } = props
  const locale = props.locale ?? "en"
  const today = props.today ?? new Date().toISOString().slice(0, 10)
  const capabilities = props.capabilities ?? clientCapabilities
  const result = useMemo(
    () => props.result ?? runView(props.data ?? [], fields, state, { today }),
    [props.result, props.data, fields, state, today],
  )
  const t = useMemo(
    () => createTranslator({ locale, messages: props.messages, t: props.t }),
    [locale, props.messages, props.t],
  )
  const basePath = props.basePath ?? ""
  const ctx: ViewerContext = {
    fields,
    state,
    result,
    items: props.data ?? result.items,
    capabilities,
    t,
    locale,
    today,
    basePath,
    interactive: Boolean(props.onStateChange),
    editable: Boolean(props.onItemChange),
    setState: (next, mode) => props.onStateChange?.(next, mode),
    hrefFor: (next) => {
      const query = serializeState(next).toString()
      return basePath + (query ? `?${query}` : "")
    },
    commit: (item, patch) => void props.onItemChange?.(item, patch),
    openItem: (item) => {
      const detail = props.detail ?? { mode: "sheet" }
      if (detail.mode === "none") detail.onOpen?.(item)
      else {
        detail.onOpen?.(item)
        props.onStateChange?.({ ...state, item: idOf(item) })
      }
    },
    actions: props.actions ?? [],
    detail: props.detail ?? { mode: "sheet" },
    renderers: props.renderers ?? {},
    dashboard: props.dashboard,
    setDashboard: props.onDashboardChange,
  }
  const Layout = props.layouts[state.layout]
  return h(
    Context.Provider,
    { value: ctx },
    h(
      "section",
      { className: props.className ?? "dv-root", "data-layout": state.layout },
      props.children,
      h(Toolbar),
      h("p", { className: "dv-total" }, t("common.items", { n: result.total })),
      h(
        "div",
        { className: "dv-body" },
        props.slicePanel === false ? null : h(SlicePanel),
        Layout ? h(Layout) : null,
      ),
      h(ItemDetail),
    ),
  )
}
