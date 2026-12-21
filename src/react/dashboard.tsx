"use client"

/** Dashboard layout (Q23): a page of sections cut into places, edited in place and rearranged. */
import { createParts } from "@ui-sdk/react/primitive"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  EllipsisIcon,
  GripVerticalIcon,
  LayoutGridIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { type CSSProperties, Fragment, type ReactNode, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Toggle } from "@/components/ui/toggle"
import { dashboard } from "../core/dashboard/dashboard.ts"
import {
  addBlock,
  addSection,
  BLOCK_KINDS,
  type BlockKind,
  blockAt,
  type DashBlock,
  type DashboardDef,
  type DashSection,
  duplicateBlock,
  duplicateSection,
  moveBlock,
  orderSections,
  removeBlock,
  removeSection,
  SECTION_HEIGHTS,
  SECTION_LAYOUTS,
  type SectionHeight,
  type SectionLayout,
  SLOTS,
  setSectionHeight,
  setSectionLayout,
  slotKey,
  slotLists,
  slotOf,
  updateBlock,
} from "../model/dashboard.ts"
import { useConfirm } from "./confirm.tsx"
import { BlockView } from "./dashboard-block.tsx"
import { useViewer } from "./viewer.tsx"

const parts = createParts(dashboard, {
  root: "div",
  section: "section",
  handle: "button",
  place: "div",
  block: "article",
  grip: "button",
})

/** The layouts to choose from, each drawn as it cuts a section. */
function LayoutMenu(props: {
  label: string
  trigger: ReactNode
  current?: SectionLayout
  onPick: (layout: SectionLayout) => void
}): ReactNode {
  const { t } = useViewer()
  return (
    <DropdownMenu onAction={(layout) => props.onPick(layout as SectionLayout)}>
      <DropdownMenuTrigger aria-label={props.label} render={<Button variant="outline" size="sm" />}>
        {props.trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80">
        <DropdownMenuGroup className="dv-layouts">
          {SECTION_LAYOUTS.map((layout) => (
            <DropdownMenuItem
              key={layout}
              value={layout}
              aria-label={t(`dashboard.layout.${layout}`)}
              data-current={layout === props.current ? "" : undefined}
            >
              <span className="dv-thumb" aria-hidden="true">
                {SLOTS[layout].map((slot) => (
                  <span key={`${slot.col}.${slot.row}`} style={area(slot)} />
                ))}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The cells of the grid a place takes, for the style sheet to lay it out. */
const area = (slot: (typeof SLOTS)[SectionLayout][number]): CSSProperties =>
  ({
    "--dv-col": `${slot.col} / span ${slot.cols}`,
    "--dv-row": `${slot.row} / span ${slot.rows}`,
  }) as CSSProperties

export interface DashboardViewProps {
  value: DashboardDef
  onValueChange: (value: DashboardDef) => void
}

export function DashboardView({ value, onValueChange }: DashboardViewProps): ReactNode {
  const { t } = useViewer()
  const [editing, setEditing] = useState(false)
  const lists = useMemo(() => slotLists(value), [value])
  const order = useMemo(() => value.sections.map((s) => s.id), [value])
  const names = useMemo(() => {
    const labels = Object.fromEntries(value.blocks.map((b) => [b.id, b.title]))
    const sectionLabels: Record<string, string> = {}
    const placeLabels: Record<string, string> = {}
    value.sections.forEach((section, i) => {
      sectionLabels[section.id] = t("dashboard.section", { n: i + 1 })
      SLOTS[section.layout].forEach((_, p) => {
        placeLabels[slotKey(section.id, p)] = t("dashboard.place", { n: i + 1, p: p + 1 })
      })
    })
    return { labels, sectionLabels, placeLabels }
  }, [value, t])
  const { ask, dialog } = useConfirm()
  const confirmed = (title: string, next: DashboardDef): void =>
    ask({
      title: t("dashboard.removeSection", { title }),
      description: t("dashboard.removeDescription"),
      run: () => onValueChange(next),
    })
  const onBlock = (block: DashBlock, action: string): void => {
    if (action === "duplicate") onValueChange(duplicateBlock(value, block.id))
    else confirmed(block.title, removeBlock(value, block.id))
  }
  const onSection = (section: DashSection, index: number, action: string): void => {
    const move = (to: number): void => {
      const ids = order.filter((id) => id !== section.id)
      ids.splice(to, 0, section.id)
      onValueChange(orderSections(value, ids))
    }
    const remove = (): void => {
      const next = removeSection(value, section.id)
      // Nothing is lost with an empty one: it goes at once.
      if (next.blocks.length === value.blocks.length) onValueChange(next)
      else confirmed(names.sectionLabels[section.id] as string, next)
    }
    const actions: Record<string, () => void> = {
      up: () => move(Math.max(0, index - 1)),
      down: () => move(index + 1),
      duplicate: () => onValueChange(duplicateSection(value, section.id)),
      delete: remove,
    }
    // Any other action is a height.
    const act = actions[action]
    if (act) act()
    else onValueChange(setSectionHeight(value, section.id, action as SectionHeight))
  }
  const adder = (index: number): ReactNode =>
    editing ? (
      <div data-slot="dv-dashboard-adder" style={{ order: index * 2 }}>
        <LayoutMenu
          label={t("dashboard.addSectionAt", { n: index + 1 })}
          trigger={
            <>
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              {t("dashboard.addSection")}
            </>
          }
          onPick={(layout) => onValueChange(addSection(value, layout, index))}
        />
      </div>
    ) : null
  return (
    <div className="dv-dashboard">
      <div data-slot="dv-dashboard-bar">
        <Toggle variant="outline" pressed={editing} onPressedChange={(next) => setEditing(next)}>
          {editing ? t("dashboard.done") : t("dashboard.edit")}
        </Toggle>
      </div>
      {value.sections.length === 0 && !editing ? (
        <p className="dv-empty">{t("dashboard.empty")}</p>
      ) : null}
      <parts.Root
        lists={lists}
        sections={order}
        labels={names.labels}
        placeLabels={names.placeLabels}
        sectionLabels={names.sectionLabels}
        label={t("layout.dashboard")}
        editing={editing}
        onListsChange={(_next, details) => {
          const { section, slot } = slotOf(details.to)
          onValueChange(moveBlock(value, details.key, section, slot))
        }}
        onSectionsChange={(next) => onValueChange(orderSections(value, next))}
      >
        {adder(0)}
        {value.sections.map((section, index) => (
          <Fragment key={section.id}>
            {/* A section without anything only shows while it can be filled. */}
            {editing || value.blocks.some((b) => b.section === section.id) ? (
              <parts.Section value={section.id} data-height={section.height}>
                {editing ? (
                  <div data-slot="dv-section-bar">
                    <parts.Handle value={section.id}>
                      <GripVerticalIcon aria-hidden="true" />
                    </parts.Handle>
                    <span>{names.sectionLabels[section.id]}</span>
                    <LayoutMenu
                      label={t("dashboard.layoutOf", { n: index + 1 })}
                      current={section.layout}
                      trigger={<LayoutGridIcon aria-hidden="true" />}
                      onPick={(layout) =>
                        onValueChange(setSectionLayout(value, section.id, layout))
                      }
                    />
                    <DropdownMenu onAction={(action) => onSection(section, index, action)}>
                      <DropdownMenuTrigger
                        aria-label={t("dashboard.actionsOf", {
                          name: names.sectionLabels[section.id] as string,
                        })}
                        render={<Button variant="ghost" size="icon-sm" />}
                      >
                        <EllipsisIcon aria-hidden="true" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuGroup>
                          <DropdownMenuItem value="up">
                            <ArrowUpIcon aria-hidden="true" />
                            {t("dashboard.up")}
                          </DropdownMenuItem>
                          <DropdownMenuItem value="down">
                            <ArrowDownIcon aria-hidden="true" />
                            {t("dashboard.down")}
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          {SECTION_HEIGHTS.map((height) => (
                            <DropdownMenuItem key={height} value={height}>
                              {t(`dashboard.height.${height}`)}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          <DropdownMenuItem value="duplicate">
                            <CopyIcon aria-hidden="true" />
                            {t("common.duplicate")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            value="delete"
                            variant="destructive"
                            data-agent-confirm={t("dashboard.removeDescription")}
                          >
                            <Trash2Icon aria-hidden="true" />
                            {t("common.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ) : null}
                <div data-slot="dv-dashboard-grid">
                  {SLOTS[section.layout].map((slot, p) => {
                    const key = slotKey(section.id, p)
                    const block = blockAt(value, section.id, p)
                    return (
                      <div key={key} data-slot="dv-dashboard-cell" style={area(slot)}>
                        <parts.Place value={key}>
                          {block ? (
                            <parts.Block key={block.id} value={block.id}>
                              <BlockView
                                block={block}
                                onViewChange={(view) =>
                                  onValueChange(updateBlock(value, block.id, { view }))
                                }
                                heading={
                                  editing ? (
                                    <>
                                      <parts.Grip value={block.id}>
                                        <GripVerticalIcon aria-hidden="true" />
                                      </parts.Grip>
                                      <Input
                                        aria-label={t("dashboard.titleOf", { name: block.title })}
                                        value={block.title}
                                        onChange={(event) =>
                                          onValueChange(
                                            updateBlock(value, block.id, {
                                              title: event.target.value,
                                            }),
                                          )
                                        }
                                      />
                                    </>
                                  ) : (
                                    <h3>{block.title}</h3>
                                  )
                                }
                                actions={
                                  editing ? (
                                    <DropdownMenu onAction={(action) => onBlock(block, action)}>
                                      <DropdownMenuTrigger
                                        aria-label={t("dashboard.actionsOf", { name: block.title })}
                                        render={<Button variant="ghost" size="icon-sm" />}
                                      >
                                        <EllipsisIcon aria-hidden="true" />
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-44">
                                        <DropdownMenuGroup>
                                          <DropdownMenuItem value="duplicate">
                                            <CopyIcon aria-hidden="true" />
                                            {t("common.duplicate")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            value="delete"
                                            variant="destructive"
                                            data-agent-confirm={t("dashboard.removeDescription")}
                                          >
                                            <Trash2Icon aria-hidden="true" />
                                            {t("common.delete")}
                                          </DropdownMenuItem>
                                        </DropdownMenuGroup>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  ) : null
                                }
                              />
                            </parts.Block>
                          ) : null}
                        </parts.Place>
                        {!block && editing ? (
                          <DropdownMenu
                            onAction={(kind) =>
                              onValueChange(addBlock(value, section.id, p, kind as BlockKind))
                            }
                          >
                            <DropdownMenuTrigger
                              aria-label={t("dashboard.addBlock", {
                                place: names.placeLabels[key] as string,
                              })}
                              render={<Button variant="ghost" size="icon" />}
                            >
                              <PlusIcon aria-hidden="true" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent className="w-48">
                              <DropdownMenuGroup>
                                {BLOCK_KINDS.map((kind) => (
                                  <DropdownMenuItem key={kind} value={kind}>
                                    {t(`dashboard.kind.${kind}`)}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </parts.Section>
            ) : null}
            {adder(index + 1)}
          </Fragment>
        ))}
      </parts.Root>
      {dialog}
    </div>
  )
}
