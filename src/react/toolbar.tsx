"use client"

/**
 * The filter line (Q6, Q8): the search and filter field, and the "View" menu that holds every view
 * option. Built from shadcn components.
 */

import {
  ArrowDownWideNarrowIcon,
  ArrowUpDownIcon,
  ArrowUpNarrowWideIcon,
  CalendarIcon,
  ChevronDownIcon,
  Columns3Icon,
  CopyIcon,
  Grid3x3Icon,
  ListIcon,
  ListOrderedIcon,
  MapPinIcon,
  PencilIcon,
  Rows2Icon,
  SaveIcon,
  Settings2Icon,
  TableColumnsSplitIcon,
  Trash2Icon,
  ZoomInIcon,
} from "lucide-react"
import { memo, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cardFieldKeys } from "../model/board.ts"
import { fieldLabel, titleField } from "../model/fields.ts"
import { LAYOUTS, TABLE_LINES } from "../model/state.ts"
import { SearchBox } from "./filter-box.tsx"
import { LAYOUT_ICONS } from "./layout-icons.ts"
import { type Choice, Choose, Row } from "./menu-row.tsx"
import { DateItems, MarkerItems, useDateKeys, ZoomItems } from "./roadmap-menus.tsx"
import { type OpenView, useViewer } from "./viewer.tsx"

/** The columns of the table: any of them, but the first text field, which names the items. */
function FieldsRow(): ReactNode {
  const { fields, state, api, t } = useViewer()
  const title = titleField(fields)
  const board = state.layout === "board"
  // The cards of the board have their own list, without the title they always show.
  const all = Object.keys(fields).filter((key) => !board || key !== title)
  const shown = board ? cardFieldKeys(fields, state) : (state.fields ?? all)
  const show = (key: string, on: boolean): void => {
    // The columns keep the order they were given; one shown again comes last.
    const next = on ? [...shown, key] : shown.filter((k) => k !== key)
    if (board) void api.setCardFields(next)
    else void api.setFields(next.join() === all.join() ? [] : next)
  }
  return (
    <Row
      icon={ListIcon}
      label={t("toolbar.fields")}
      value={
        <span className="truncate">
          {shown.map((key) => fieldLabel(key, fields[key])).join(", ")}
        </span>
      }
    >
      <DropdownMenuGroup>
        {all.map((key) => (
          <DropdownMenuCheckboxItem
            key={key}
            value={key}
            checked={shown.includes(key)}
            disabled={key === title}
            onCheckedChange={(on) => show(key, on)}
          >
            {fieldLabel(key, fields[key])}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuGroup>
    </Row>
  )
}

/** The roadmap's markers, in the View menu. */
function MarkersRow(): ReactNode {
  const { fields, state, t } = useViewer()
  const shown = (state.markers ?? []).map((key) => fieldLabel(key, fields[key]))
  return (
    <Row
      icon={MapPinIcon}
      label={t("roadmap.markers")}
      empty={shown.length === 0}
      value={<span className="truncate">{shown.join(", ") || t("toolbar.none")}</span>}
    >
      <MarkerItems />
    </Row>
  )
}

/** The roadmap's date fields, in the View menu. */
function DatesRow(): ReactNode {
  const { fields, t } = useViewer()
  const { start, end } = useDateKeys()
  const shown = [start, end].filter(Boolean).map((key) => fieldLabel(key, fields[key]))
  return (
    <Row
      icon={CalendarIcon}
      label={t("toolbar.dates")}
      empty={shown.length === 0}
      value={<span className="truncate">{shown.join(", ") || t("toolbar.none")}</span>}
    >
      <DateItems />
    </Row>
  )
}

export function ViewOptions({
  label,
}: {
  /** Names a menu for a view inside something else: an icon, and the layout stays as it is. */
  label?: string
}): ReactNode {
  const { fields, state, api, t, openView } = useViewer()
  const none = { value: "", label: t("toolbar.none") }
  const choices = (type?: string): Choice[] => [
    none,
    ...Object.entries(fields)
      .filter(([, def]) => !type || def.type === type)
      .map(([value, def]) => ({ value, label: fieldLabel(value, def) })),
  ]
  /** For grouping and slicing, which titles are not for. */
  const byValue = (off: string): Choice[] => [
    ...choices()
      .slice(1)
      .filter((c) => c.value !== titleField(fields)),
    { value: "", label: off },
  ]
  const sortable = choices()
    .slice(1)
    .filter((c) => fields[c.value]?.sortable !== false)
  const sort = state.sort[0]
  const sortLabel = sort ? fieldLabel(sort.field, fields[sort.field]) : none.label
  const SortIcon = sort?.dir === "desc" ? ArrowDownWideNarrowIcon : ArrowUpNarrowWideIcon
  return (
    <DropdownMenu>
      {label ? (
        <DropdownMenuTrigger aria-label={label} render={<Button variant="ghost" size="icon-sm" />}>
          <Settings2Icon aria-hidden="true" />
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger render={<Button variant="outline" size="lg" />}>
          <Settings2Icon data-icon="inline-start" aria-hidden="true" />
          {t("toolbar.view")}
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent align="end" className="w-96 max-w-[calc(100vw-1rem)] p-3">
        {/* The layouts side by side, as segments: still radio items of the menu. */}
        {label ? null : (
          <DropdownMenuRadioGroup
            name="layout"
            aria-label={t("toolbar.layout")}
            className="grid grid-cols-3 gap-1 rounded-lg border p-1"
            value={state.layout}
            onValueChange={(layout) => void api.setLayout(String(layout))}
          >
            {LAYOUTS.map((layout) => {
              const Icon = LAYOUT_ICONS[layout]
              return (
                <DropdownMenuRadioItem
                  key={layout}
                  value={layout}
                  className="justify-center border border-transparent px-2 py-1.5 text-muted-foreground data-checked:border-border data-checked:bg-muted data-checked:font-medium data-checked:text-foreground [&>span:first-child]:hidden"
                >
                  <Icon aria-hidden="true" />
                  {t(`layout.${layout}`)}
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        )}
        <DropdownMenuGroup className={label ? undefined : "mt-3"}>
          {state.layout === "board" ? <FieldsRow /> : null}
          {state.layout === "table" ? (
            <>
              <FieldsRow />
              <Choose
                icon={Grid3x3Icon}
                name="lines"
                label={t("toolbar.lines")}
                value={state.lines ?? "rows"}
                choices={TABLE_LINES.map((lines) => ({ value: lines, label: t(`lines.${lines}`) }))}
                onChange={(lines) => void api.setLines(lines)}
              />
            </>
          ) : null}
          {state.layout === "board" ? (
            <Choose
              icon={Columns3Icon}
              name="columns"
              label={t("toolbar.columns")}
              value={state.columns ?? ""}
              choices={choices("select")}
              onChange={(field) => void api.setColumns(field)}
            />
          ) : null}
          <Choose
            icon={Rows2Icon}
            name="group"
            label={t("toolbar.group")}
            value={state.group ?? ""}
            choices={byValue(t("toolbar.noGrouping"))}
            onChange={(field) => void api.setGroup(field)}
          />
          {state.layout === "roadmap" ? <MarkersRow /> : null}
          <Row
            icon={ArrowUpDownIcon}
            label={t("toolbar.sortBy")}
            empty={!sort}
            {...(sort
              ? {
                  name: `${t("toolbar.row", { label: t("toolbar.sortBy") })} ${sortLabel}, ${t(`toolbar.${sort.dir}`)}`,
                }
              : {})}
            value={
              <>
                {sort ? <SortIcon aria-hidden="true" /> : null}
                <span className="truncate">{sortLabel}</span>
              </>
            }
          >
            <DropdownMenuRadioGroup
              name="sort"
              value={sort?.field ?? ""}
              onValueChange={(field) => void api.setSort(String(field), sort?.dir)}
            >
              {[...sortable, { value: "", label: t("toolbar.noSorting") }].map((choice) => (
                <DropdownMenuRadioItem key={choice.value} value={choice.value}>
                  {choice.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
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
          </Row>
          {state.layout === "roadmap" ? (
            <>
              <DatesRow />
              <Row
                icon={ZoomInIcon}
                label={t("toolbar.zoom")}
                value={<span className="truncate">{t(`zoom.${state.zoom}`)}</span>}
              >
                <ZoomItems />
              </Row>
            </>
          ) : null}
          <Choose
            icon={ListOrderedIcon}
            name="sum"
            label={t("toolbar.aggregate")}
            value={state.aggregate.op === "sum" ? String(state.aggregate.field) : ""}
            choices={choices("number")}
            onChange={(field) => void api.setSum(field)}
          />
          <Choose
            icon={TableColumnsSplitIcon}
            name="slice"
            label={t("toolbar.slice")}
            value={state.slice ?? ""}
            choices={byValue(t("toolbar.noSlicing"))}
            onChange={(field) => void api.setSlice(field)}
          />
        </DropdownMenuGroup>
        {state.layout === "roadmap" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuCheckboxItem
                value="truncate"
                checked={!state.fullTitles}
                onCheckedChange={(on) => void api.setFullTitles(!on)}
              >
                {t("toolbar.truncate")}
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                value="dates"
                checked={state.showDates === true}
                onCheckedChange={(on) => void api.setShowDates(on)}
              >
                {t("toolbar.showDates")}
              </DropdownMenuCheckboxItem>
            </DropdownMenuGroup>
          </>
        ) : null}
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

export const Toolbar = memo(function Toolbar(): ReactNode {
  return (
    <div data-slot="dv-toolbar" className="flex flex-wrap items-center gap-2 *:[search]:basis-48">
      <SearchBox />
      <Changes />
      <ViewOptions />
    </div>
  )
})
