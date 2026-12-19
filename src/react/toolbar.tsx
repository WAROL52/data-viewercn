"use client"

/**
 * The filter line (Q6, Q8): the search and filter field, and the "View" menu that holds every view
 * option. Built from shadcn components.
 */

import {
  ChevronDownIcon,
  CopyIcon,
  PencilIcon,
  SaveIcon,
  Settings2Icon,
  Trash2Icon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { fieldLabel } from "../model/fields.ts"
import { LAYOUTS, ZOOMS } from "../model/state.ts"
import { SearchBox } from "./filter-box.tsx"
import { LAYOUT_ICONS } from "./layout-icons.ts"
import { type OpenView, useViewer } from "./viewer.tsx"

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
  const { fields, state, api, t, openView } = useViewer()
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
        {openView ? <ViewActions view={openView} /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The open view itself, as in GitHub's View menu. */
function ViewActions({ view }: { view: OpenView }): ReactNode {
  const { t } = useViewer()
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => view.run("rename")}>
          <PencilIcon aria-hidden="true" />
          {t("tabs.renameView")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => view.run("duplicate")}>
          <CopyIcon aria-hidden="true" />
          {t("tabs.duplicateView")}
        </DropdownMenuItem>
        {view.unsaved ? (
          <DropdownMenuItem onSelect={() => view.run("save")}>
            <SaveIcon aria-hidden="true" />
            {t("tabs.save")}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          variant="destructive"
          data-agent-confirm={t("tabs.deleteDescription")}
          onSelect={() => view.run("delete")}
        >
          <Trash2Icon aria-hidden="true" />
          {t("tabs.deleteView")}
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  )
}

/** What to do with the unsaved changes of the open view, when `ViewTabs` reports some. */
function Changes(): ReactNode {
  const { openView, t } = useViewer()
  if (!openView?.unsaved) return null
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => openView.run("discard")}>
        {t("toolbar.discard")}
      </Button>
      <ButtonGroup>
        <Button size="lg" onClick={() => openView.run("save")}>
          {t("common.save")}
        </Button>
        <DropdownMenu onAction={() => openView.run("save-as")}>
          <DropdownMenuTrigger
            aria-label={t("toolbar.saveOptions")}
            render={<Button size="icon-lg" />}
          >
            <ChevronDownIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuItem value="save-as">{t("tabs.saveAs")}</DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </ButtonGroup>
    </>
  )
}

export function Toolbar(): ReactNode {
  return (
    <div data-slot="dv-toolbar" className="flex flex-wrap items-center gap-2 *:[search]:basis-48">
      <SearchBox />
      <Changes />
      <ViewOptions />
    </div>
  )
}
