"use client"

/**
 * The filter field, as GitHub Projects has it: it filters as you type and suggests, at the word of
 * the caret, fields, operators and values.
 */

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteSeparator,
} from "@ui-sdk/react/autocomplete"
import {
  CalendarIcon,
  CaseSensitiveIcon,
  CircleCheckIcon,
  CircleMinusIcon,
  CirclePlusIcon,
  CircleSlashIcon,
  HashIcon,
  type LucideIcon,
  SearchIcon,
  SquareChevronDownIcon,
  ToggleLeftIcon,
  XIcon,
} from "lucide-react"
import {
  Fragment,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Badge } from "@/components/ui/badge"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { type FieldDef, type FieldType, fieldLabel } from "../model/fields.ts"
import { type Suggestion, suggest } from "../model/suggest.ts"
import { useViewer } from "./viewer.tsx"

const TYPE_ICONS: Record<FieldType, LucideIcon> = {
  text: CaseSensitiveIcon,
  number: HashIcon,
  date: CalendarIcon,
  select: SquareChevronDownIcon,
  boolean: ToggleLeftIcon,
}
const OPERATOR_ICONS: Record<string, LucideIcon> = {
  and: CirclePlusIcon,
  or: CircleSlashIcon,
  exclude: CircleMinusIcon,
}
const KIND_ICONS = { no: CircleMinusIcon, has: CircleCheckIcon, exclude: CircleMinusIcon }
/** How long typing must pause before the view follows. */
const PAUSE = 150

/** The words of a filter, the value of each `field:value` set apart. */
function Highlighted({ query }: { query: string }): ReactNode {
  const tokens = [...query.matchAll(/\s+|(?:"[^"]*"?|[^\s"])+/g)]
  return tokens.map((match) => {
    const [token] = match
    const colon = token.indexOf(":")
    return colon === -1 ? (
      <span key={match.index}>{token}</span>
    ) : (
      <span key={match.index}>
        {token.slice(0, colon + 1)}
        <span className="rounded-sm bg-primary/15 text-primary">{token.slice(colon + 1)}</span>
      </span>
    )
  })
}

export function SearchBox(): ReactNode {
  const { fields, items, me, state, result, api, t } = useViewer()
  const [draft, setDraft] = useState(state.q)
  const [caret, setCaret] = useState(state.q.length)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const group = useRef<HTMLDivElement>(null)
  const before = useRef<HTMLSpanElement>(null)
  /** Where the caret goes once a chosen suggestion is written. */
  const place = useRef<number | null>(null)
  /** Whether the chosen suggestion leads to another choice. */
  const more = useRef(false)
  const applied = useRef(state.q)
  applied.current = state.q

  // A view change brings its own text; what is being typed keeps its spaces.
  useEffect(() => setDraft((text) => (text.trim() === state.q ? text : state.q)), [state.q])
  useEffect(() => {
    const q = draft.trim()
    if (q === applied.current) return
    const timer = setTimeout(() => api.setQuery(q, { reason: "query-input" }), PAUSE)
    return () => clearTimeout(timer)
  }, [draft, api])
  useLayoutEffect(() => {
    if (place.current === null || draft === "") return
    input.current?.setSelectionRange(place.current, place.current)
    place.current = null
  }, [draft])

  const found = useMemo(
    () => suggest(draft, Math.min(caret, draft.length), { fields, items, ...(me ? { me } : {}) }),
    [draft, caret, fields, items, me],
  )
  /** A choice is written as the whole field, so the list's value is the text it leaves. */
  const written = (option: Suggestion): string =>
    draft.slice(0, found.from) + option.insert + draft.slice(found.to)

  // The list opens under the word it completes.
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => {
        // The list only opens from the field, so both are there.
        const x = (before.current as HTMLElement).getBoundingClientRect().right
        const { top, bottom } = (group.current as HTMLElement).getBoundingClientRect()
        return { x, y: top, top, bottom, left: x, right: x, width: 0, height: bottom - top }
      },
    }),
    [],
  )

  return (
    <search className="min-w-0 flex-1">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          api.setQuery(draft.trim(), { event: event.nativeEvent })
        }}
      >
        <Autocomplete
          value={draft}
          open={open && found.options.length > 0}
          filter={false}
          openOnFocus
          onOpenChange={(next, details) => {
            // Choosing a field or an operator goes on to what comes after it.
            if (!next && details.reason === "item-press" && more.current) return details.cancel()
            setOpen(next)
          }}
          onValueChange={(next, details) => {
            setDraft(next)
            if (details.reason === "item-press") {
              const option = found.options.find((o) => written(o) === next) as Suggestion
              more.current = option.more
              place.current = found.from + option.insert.length
              setCaret(place.current)
            } else {
              more.current = false
              setCaret((input.current as HTMLInputElement).selectionStart as number)
            }
          }}
        >
          <InputGroup ref={group} className="h-9">
            <InputGroupAddon>
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            {/* The text is drawn under a clear field, so that values can take a color. */}
            <div className="relative h-full min-w-0 flex-1">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-1.5 text-sm"
              >
                <span
                  data-slot="dv-query-text"
                  className="whitespace-pre"
                  style={{ transform: `translateX(-${scrolled}px)` }}
                >
                  <Highlighted query={draft} />
                </span>
                {/* Measures where the word at the caret starts. */}
                <span
                  ref={before}
                  className="invisible absolute start-1.5 whitespace-pre"
                  style={{ transform: `translateX(-${scrolled}px)` }}
                >
                  {draft.slice(0, found.from)}
                </span>
              </div>
              <AutocompleteInput
                ref={input}
                render={<InputGroupInput />}
                aria-label={t("search.label")}
                placeholder={t("search.placeholder")}
                spellCheck={false}
                onSelect={(event) => setCaret(event.currentTarget.selectionStart as number)}
                onScroll={(event) => setScrolled(event.currentTarget.scrollLeft)}
                className="relative h-full w-full px-1.5 text-sm text-transparent caret-foreground md:text-sm"
              />
            </div>
            {draft === "" ? null : (
              <InputGroupAddon align="inline-end">
                {state.q === "" ? null : (
                  <Badge variant="secondary">
                    <span aria-hidden="true">{result.items.length}</span>
                    <span className="sr-only">
                      {t("toolbar.results", { n: result.items.length })}
                    </span>
                  </Badge>
                )}
                <InputGroupButton
                  size="icon-xs"
                  aria-label={t("search.clear")}
                  onClick={() => {
                    setDraft("")
                    setCaret(0)
                    api.setQuery("")
                  }}
                >
                  <XIcon aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <AutocompleteContent
            anchor={anchor}
            align="start"
            sideOffset={4}
            aria-label={t("filter.suggestions")}
            className="z-50 max-h-80 w-72 overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg"
          >
            <AutocompleteList>
              {found.options.map((option, index) => {
                const def = fields[option.name]
                const label = fieldLabel(option.name, def)
                const text = {
                  field: () => label,
                  value: () => option.name,
                  operator: () =>
                    t(
                      option.name === "exclude"
                        ? "filter.excludeAny"
                        : (`filter.${option.name}` as "filter.and"),
                    ),
                  no: () => t("filter.no", { field: label.toLowerCase() }),
                  has: () => t("filter.has", { field: label.toLowerCase() }),
                  exclude: () => t("filter.exclude", { field: label.toLowerCase() }),
                }[option.kind]()
                const Icon =
                  option.kind === "field"
                    ? TYPE_ICONS[(def as FieldDef).type]
                    : option.kind === "operator"
                      ? OPERATOR_ICONS[option.name]
                      : option.kind === "value"
                        ? undefined
                        : KIND_ICONS[option.kind]
                const value = written(option)
                return (
                  <Fragment key={`${option.kind}:${option.name}`}>
                    {option.kind === "operator" && found.options[index - 1]?.kind === "field" ? (
                      <AutocompleteSeparator className="-mx-1.5 my-1.5 h-px bg-border" />
                    ) : null}
                    <AutocompleteItem
                      value={value}
                      label={value}
                      aria-label={text}
                      className="flex cursor-default items-center gap-3 rounded-md px-2.5 py-1.5 text-sm select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                    >
                      {Icon ? (
                        <Icon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      ) : null}
                      {option.color ? (
                        <span
                          aria-hidden="true"
                          className="size-3 shrink-0 rounded-full"
                          style={{ background: option.color }}
                        />
                      ) : null}
                      <span className="flex min-w-0 flex-col">
                        <span className={option.detail ? "font-semibold" : "truncate"}>{text}</span>
                        {option.detail ? (
                          <span className="text-xs text-muted-foreground">{option.detail}</span>
                        ) : null}
                      </span>
                    </AutocompleteItem>
                  </Fragment>
                )
              })}
            </AutocompleteList>
          </AutocompleteContent>
        </Autocomplete>
      </form>
    </search>
  )
}
