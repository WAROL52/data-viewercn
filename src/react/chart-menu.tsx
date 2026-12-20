"use client"

/** "Configure": the menu under the chart's button, with the options its layout has (Q22). */

import {
  ArrowUpDownIcon,
  ChartColumnIcon,
  ChartPieIcon,
  DownloadIcon,
  EyeIcon,
  GroupIcon,
  HashIcon,
  ListTreeIcon,
  MoveHorizontalIcon,
  MoveVerticalIcon,
  PaletteIcon,
  SettingsIcon,
  SigmaIcon,
  SparklesIcon,
  TargetIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { chartOptions, chartVariants, variantOf } from "../model/chart.ts"
import { fieldLabel, titleField } from "../model/fields.ts"
import { CHART_STATS, CHART_TYPES, type ChartConfig } from "../model/state.ts"
import { Choose, Row } from "./menu-row.tsx"
import { useViewer } from "./viewer.tsx"

/** A row that ticks any of a few values. */
function Checks<T extends string>(props: {
  icon: typeof EyeIcon
  label: string
  offered: readonly T[]
  chosen: T[]
  nameOf: (value: T) => string
  onChange: (chosen: T[]) => void
}): ReactNode {
  const { t } = useViewer()
  const ticked = props.offered.filter((value) => props.chosen.includes(value))
  return (
    <Row
      icon={props.icon}
      label={props.label}
      empty={ticked.length === 0}
      value={
        <span className="truncate">
          {ticked.length > 0 ? ticked.map(props.nameOf).join(", ") : t("chart.noGroup")}
        </span>
      }
    >
      <DropdownMenuGroup>
        {props.offered.map((value) => (
          <DropdownMenuCheckboxItem
            key={value}
            value={value}
            checked={props.chosen.includes(value)}
            onCheckedChange={(on) =>
              props.onChange(
                on ? [...props.chosen, value] : props.chosen.filter((v) => v !== value),
              )
            }
          >
            {props.nameOf(value)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuGroup>
    </Row>
  )
}

const SLICES = [3, 4, 5, 6, 8]

export function ChartMenu({
  config,
  onExport,
}: {
  config: ChartConfig
  onExport: (format: "svg" | "png") => void
}): ReactNode {
  const { fields, api, t } = useViewer()
  const set = (patch: Partial<ChartConfig>) => void api.setChart(patch)
  const options = chartOptions(config.type)
  const byValue = Object.entries(fields)
    .filter(([key]) => key !== titleField(fields))
    .map(([value, def]) => ({ value, label: fieldLabel(value, def) }))
  const dates = byValue.filter((c) => fields[c.value]?.type === "date")
  const along = config.type === "calendar" ? dates : byValue
  // A gauge of everything has no axis.
  const axis = config.type !== "gauge" || config.flags.includes("byCategory")
  const none = { value: "", label: t("chart.noGroup") }
  const targets = [...new Set([10, 25, 50, 100, 250, 500, 1000, config.target ?? 10])]
  const numbers = byValue.filter((c) => fields[c.value]?.type === "number")
  const firstNumber = numbers[0]?.value
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <SettingsIcon aria-hidden="true" />
        {t("chart.configure")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1rem)] p-2">
        <DropdownMenuGroup>
          <Choose
            icon={ChartColumnIcon}
            name="layout"
            label={t("chart.type")}
            value={config.type}
            // A calendar needs dates.
            choices={CHART_TYPES.filter((type) => type !== "calendar" || dates.length > 0).map(
              (value) => ({ value, label: t(`chart.type.${value}`) }),
            )}
            onChange={(type) => set({ type: type as ChartConfig["type"] })}
          />
          <Choose
            icon={SparklesIcon}
            name="variant"
            label={t("chart.variant")}
            value={variantOf(config)}
            choices={chartVariants(config).map((value) => ({
              value,
              label: t(`chart.variant.${value}`),
            }))}
            onChange={(variant) => set({ variant: variant as ChartConfig["variant"] })}
          />
          {axis ? (
            <Choose
              icon={MoveHorizontalIcon}
              name="x"
              label={t("chart.x")}
              value={config.x}
              choices={along}
              onChange={(x) => set({ x })}
            />
          ) : null}
          {options.group ? (
            <Choose
              icon={GroupIcon}
              name="group"
              label={t("chart.group")}
              value={config.group ?? ""}
              // A flow goes somewhere: it always has its second level.
              choices={config.type === "sankey" ? byValue : [none, ...byValue]}
              onChange={(group) => set({ group })}
            />
          ) : null}
          {options.third && config.group ? (
            <Choose
              icon={ListTreeIcon}
              name="third"
              label={t("chart.third")}
              value={config.third ?? ""}
              choices={[
                none,
                ...byValue.filter((c) => c.value !== config.x && c.value !== config.group),
              ]}
              onChange={(third) => set({ third })}
            />
          ) : null}
          {options.target ? (
            <Choose
              icon={TargetIcon}
              name="target"
              label={t("chart.target")}
              value={config.target ? String(config.target) : ""}
              choices={[
                { value: "", label: t("chart.auto") },
                ...targets
                  .sort((a, b) => a - b)
                  .map((n) => ({ value: String(n), label: String(n) })),
              ]}
              onChange={(n) => set({ target: Number(n) })}
            />
          ) : null}
          {firstNumber ? (
            <Choose
              icon={MoveVerticalIcon}
              name="y"
              label={t("chart.y")}
              value={config.y.op}
              choices={(["count", "sum", "avg", "min", "max"] as const).map((value) => ({
                value,
                label: t(`agg.${value}`),
              }))}
              onChange={(op) =>
                set({
                  y:
                    op === "count"
                      ? { op }
                      : { op: op as ChartConfig["y"]["op"], field: config.y.field ?? firstNumber },
                })
              }
            />
          ) : null}
          {config.y.field ? (
            <Choose
              icon={SigmaIcon}
              name="field"
              label={t("chart.field")}
              value={config.y.field}
              choices={numbers}
              onChange={(field) => set({ y: { op: config.y.op, field } })}
            />
          ) : null}
          {options.sort ? (
            <Choose
              icon={ArrowUpDownIcon}
              name="order"
              label={t("chart.sort")}
              value={config.sort}
              choices={(["none", "asc", "desc"] as const).map((value) => ({
                value,
                label: t(`chart.sort.${value}`),
              }))}
              onChange={(sort) => set({ sort: sort as ChartConfig["sort"] })}
            />
          ) : null}
          {options.maxSlices ? (
            <Choose
              icon={ChartPieIcon}
              name="slices"
              label={t("chart.maxSlices")}
              value={String(config.maxSlices ?? 0)}
              choices={[
                { value: "0", label: t("chart.allSlices") },
                ...SLICES.map((n) => ({ value: String(n), label: String(n) })),
              ]}
              onChange={(n) => set({ maxSlices: Number(n) })}
            />
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <Checks
            icon={PaletteIcon}
            label={t("chart.style")}
            offered={options.styles}
            chosen={config.flags}
            nameOf={(flag) => t(`chart.flag.${flag}`)}
            onChange={(flags) => set({ flags })}
          />
          <Checks
            icon={EyeIcon}
            label={t("chart.flags")}
            offered={options.flags}
            chosen={config.flags}
            nameOf={(flag) => t(`chart.flag.${flag}`)}
            onChange={(flags) => set({ flags })}
          />
          <Checks
            icon={HashIcon}
            label={t("chart.stats")}
            offered={CHART_STATS}
            chosen={config.stats}
            nameOf={(stat) => t(`chart.stat.${stat}`)}
            onChange={(stats) => set({ stats })}
          />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {(["svg", "png"] as const).map((format) => (
            <DropdownMenuItem key={format} onSelect={() => onExport(format)}>
              <DownloadIcon aria-hidden="true" />
              {t(`chart.export.${format}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
