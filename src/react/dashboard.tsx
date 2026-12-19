"use client"

/** Dashboard layout (Q23): sections in rows, edited in place and rearranged by pointer, keyboard or agent. */
import { confirm } from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { createParts } from "@ui-sdk/react/primitive"
import { type ReactNode, useMemo, useState } from "react"
import { dashboard } from "../core/dashboard/dashboard.ts"
import {
  addRow,
  addSection,
  applyDashboardLists,
  type DashboardDef,
  type DashSection,
  dashboardLists,
  duplicateSection,
  MAX_ROW_SPAN,
  removeSection,
  SECTION_KINDS,
  type SectionKind,
  updateSection,
} from "../model/dashboard.ts"
import { aggregate, filterItems } from "../model/engine.ts"
import { resolveChart } from "../model/state.ts"
import { cellText, formatAggregate } from "../model/table.ts"
import { ChartBlock } from "./chart.tsx"
import { useViewer } from "./viewer.tsx"

const parts = createParts(dashboard, { root: "div", row: "div", section: "section" })

function SectionBody({ section }: { section: DashSection }): ReactNode {
  const { fields, result, t, locale } = useViewer()
  const items = useMemo(
    () => (section.q ? filterItems(result.items, fields, section.q) : result.items),
    [result.items, fields, section.q],
  )
  if (section.kind === "text") return <p>{section.text}</p>
  if (section.kind === "stat") {
    const stat = section.stat ?? { aggregate: { op: "count" as const } }
    const value = aggregate(items, stat.aggregate, fields)
    return (
      <p className="dv-stat-value">
        <strong>
          {stat.aggregate.op === "count" ? items.length : formatAggregate(value, locale)}
        </strong>
        <span>{stat.label ?? t(`agg.${stat.aggregate.op}`)}</span>
      </p>
    )
  }
  if (section.kind === "table") {
    const columns = section.table?.fields.length
      ? section.table.fields
      : Object.keys(fields).slice(0, 3)
    return (
      <ul className="dv-mini-table">
        {items.slice(0, section.table?.limit ?? 6).map((item) => (
          <li key={String(item.id)}>
            {columns.map((c) => (
              <span key={c}>{cellText(fields[c], item[c], locale)}</span>
            ))}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ChartBlock
      items={items}
      fields={fields}
      config={resolveChart(section.chart, fields)}
      t={t}
      locale={locale}
    />
  )
}

export interface DashboardViewProps {
  value: DashboardDef
  onValueChange: (value: DashboardDef) => void
}

export function DashboardView({ value, onValueChange }: DashboardViewProps): ReactNode {
  const { t } = useViewer()
  const [editing, setEditing] = useState(false)
  const lists = useMemo(() => dashboardLists(value), [value])
  const labels = useMemo(
    () => Object.fromEntries(value.sections.map((s) => [s.id, s.title])),
    [value],
  )
  const rowLabels = useMemo(
    () => Object.fromEntries(value.rows.map((r, i) => [r.id, t("dashboard.row", { n: i + 1 })])),
    [value.rows, t],
  )
  const remove = async (section: DashSection): Promise<void> => {
    const yes = await confirm({
      title: t("dashboard.removeSection", { title: section.title }),
      description: t("dashboard.removeDescription"),
      confirmLabel: t("common.delete"),
    })
    if (yes) onValueChange(removeSection(value, section.id))
  }
  const act = (section: DashSection, action: string): void => {
    const change = (patch: Partial<DashSection>): void =>
      onValueChange(updateSection(value, section.id, patch))
    const actions = {
      wider: () => change({ span: section.span + 1 }),
      narrower: () => change({ span: Math.max(1, section.span - 1) }),
      taller: () => change({ rowSpan: Math.min(MAX_ROW_SPAN, section.rowSpan + 1) }),
      shorter: () => change({ rowSpan: Math.max(1, section.rowSpan - 1) }),
      duplicate: () => onValueChange(duplicateSection(value, section.id)),
      delete: () => void remove(section),
    }
    actions[action as keyof typeof actions]()
  }
  return (
    <div className="dv-dashboard">
      <div data-slot="dv-dashboard-bar">
        <Button aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? t("dashboard.done") : t("dashboard.edit")}
        </Button>
        {editing ? (
          <>
            <Menu onAction={(kind) => onValueChange(addSection(value, kind as SectionKind))}>
              <MenuTrigger>{t("dashboard.addSection")}</MenuTrigger>
              <MenuContent>
                {SECTION_KINDS.map((kind) => (
                  <MenuItem key={kind} value={kind}>
                    {t(`dashboard.kind.${kind}`)}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
            <Button onClick={() => onValueChange(addRow(value))}>{t("dashboard.addRow")}</Button>
          </>
        ) : null}
      </div>
      <parts.Root
        lists={lists}
        labels={labels}
        rowLabels={rowLabels}
        label={t("layout.dashboard")}
        editing={editing}
        onListsChange={(next) => onValueChange(applyDashboardLists(value, next))}
      >
        {value.rows.map((row) => (
          <parts.Row
            key={row.id}
            value={row.id}
            data-height={row.height}
            style={{ "--dv-cols": row.cols } as object}
          >
            {value.sections
              .filter((s) => s.row === row.id)
              .map((section) => (
                <parts.Section
                  key={section.id}
                  value={section.id}
                  style={{ "--dv-span": section.span, "--dv-row-span": section.rowSpan } as object}
                >
                  <header>
                    <h3>{section.title}</h3>
                    {editing ? (
                      <Menu onAction={(action) => act(section, action)}>
                        <MenuTrigger aria-label={t("common.actions")}>⋯</MenuTrigger>
                        <MenuContent>
                          <MenuItem value="wider">{t("dashboard.wider")}</MenuItem>
                          <MenuItem value="narrower">{t("dashboard.narrower")}</MenuItem>
                          <MenuItem value="taller">{t("dashboard.taller")}</MenuItem>
                          <MenuItem value="shorter">{t("dashboard.shorter")}</MenuItem>
                          <MenuItem value="duplicate">{t("common.duplicate")}</MenuItem>
                          <MenuItem
                            value="delete"
                            data-agent-confirm={t("dashboard.removeDescription")}
                          >
                            {t("common.delete")}
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    ) : null}
                  </header>
                  <SectionBody section={section} />
                </parts.Section>
              ))}
          </parts.Row>
        ))}
      </parts.Root>
    </div>
  )
}
