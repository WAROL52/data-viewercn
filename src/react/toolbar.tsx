"use client"

/**
 * The filter line (Q6, Q8): the search and filter field, and the "View" menu that holds every view
 * option. Built from shadcn components.
 */

import { SearchIcon, Settings2Icon, XIcon } from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { fieldLabel } from "../model/fields.ts"
import { LAYOUTS, ZOOMS } from "../model/state.ts"
import { LAYOUT_ICONS } from "./layout-icons.ts"
import { useViewer } from "./viewer.tsx"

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
  const { state, result, api, t } = useViewer()
  const [draft, setDraft] = useState(state.q)
  const [scrolled, setScrolled] = useState(0)
  useEffect(() => setDraft(state.q), [state.q])
  return (
    <search className="min-w-0 flex-1">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          api.setQuery(draft.trim(), { event: event.nativeEvent })
        }}
      >
        <InputGroup className="h-9">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          {/* The text is drawn under a clear field, so that values can take a color. */}
          <div className="relative h-full min-w-0 flex-1">
            <div
              aria-hidden="true"
              data-slot="dv-query-text"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-1.5 text-sm"
            >
              <span className="whitespace-pre" style={{ transform: `translateX(-${scrolled}px)` }}>
                <Highlighted query={draft} />
              </span>
            </div>
            <InputGroupInput
              aria-label={t("search.label")}
              placeholder={t("search.placeholder")}
              value={draft}
              onValueChange={(value) => setDraft(value)}
              onScroll={(event) => setScrolled(event.currentTarget.scrollLeft)}
              className="relative h-full w-full px-1.5 text-sm text-transparent caret-foreground md:text-sm"
            />
          </div>
          {state.q === "" && draft === "" ? null : (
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
                  api.setQuery("")
                }}
              >
                <XIcon aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </form>
    </search>
  )
}

interface Choice {
  value: string
  label: string
}

/** One option of the view, as a submenu that says what is chosen. */
function Option({
  name,
  label,
  value,
  choices,
  onChange,
  children,
}: {
  name: string
  label: string
  value: string
  choices: Choice[]
  onChange: (value: string) => void
  children?: ReactNode
}): ReactNode {
  return (
    <DropdownMenuSub>
      {/* The value takes the free room, the arrow follows it. */}
      <DropdownMenuSubTrigger className="[&>svg:last-child]:ms-0">
        {label}
        <span className="ms-auto ps-4 text-muted-foreground">
          {choices.find((choice) => choice.value === value)?.label}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-44">
        <DropdownMenuRadioGroup
          name={name}
          value={value}
          onValueChange={(v) => onChange(String(v))}
        >
          {choices.map((choice) => (
            <DropdownMenuRadioItem key={choice.value} value={choice.value}>
              {choice.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export function ViewOptions(): ReactNode {
  const { fields, state, api, t } = useViewer()
  const none = { value: "", label: t("toolbar.none") }
  const choices = (type?: string): Choice[] => [
    none,
    ...Object.entries(fields)
      .filter(([, def]) => !type || def.type === type)
      .map(([value, def]) => ({ value, label: fieldLabel(value, def) })),
  ]
  const sort = state.sort[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="lg" />}>
        <Settings2Icon data-icon="inline-start" aria-hidden="true" />
        {t("toolbar.view")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("toolbar.layout")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            name="layout"
            value={state.layout}
            onValueChange={(layout) => void api.setLayout(String(layout))}
          >
            {LAYOUTS.map((layout) => {
              const Icon = LAYOUT_ICONS[layout]
              return (
                <DropdownMenuRadioItem key={layout} value={layout}>
                  <Icon aria-hidden="true" />
                  {t(`layout.${layout}`)}
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <Option
            name="group"
            label={t("toolbar.group")}
            value={state.group ?? ""}
            choices={choices()}
            onChange={(field) => void api.setGroup(field)}
          />
          <Option
            name="sort"
            label={t("toolbar.sortBy")}
            value={sort?.field ?? ""}
            choices={choices()}
            onChange={(field) => void api.setSort(field, sort?.dir)}
          >
            {sort ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup
                  name="direction"
                  value={sort.dir}
                  onValueChange={(dir) => void api.setSort(sort.field, dir as "asc" | "desc")}
                >
                  <DropdownMenuRadioItem value="asc">{t("toolbar.asc")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="desc">{t("toolbar.desc")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </>
            ) : null}
          </Option>
          {state.layout === "board" ? (
            <Option
              name="columns"
              label={t("toolbar.columns")}
              value={state.columns ?? ""}
              choices={choices("select")}
              onChange={(field) => void api.setColumns(field)}
            />
          ) : null}
          <Option
            name="sum"
            label={t("toolbar.aggregate")}
            value={state.aggregate.op === "sum" ? String(state.aggregate.field) : ""}
            choices={choices("number")}
            onChange={(field) => void api.setSum(field)}
          />
          {state.layout === "roadmap" ? (
            <Option
              name="zoom"
              label={t("toolbar.zoom")}
              value={state.zoom}
              choices={ZOOMS.map((zoom) => ({ value: zoom, label: t(`zoom.${zoom}`) }))}
              onChange={(zoom) => void api.setZoom(zoom)}
            />
          ) : null}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Toolbar(): ReactNode {
  return (
    <div data-slot="dv-toolbar" className="flex items-center gap-2">
      <SearchBox />
      <ViewOptions />
    </div>
  )
}
