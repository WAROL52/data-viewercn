"use client"

/** "Configure chart": the panel beside the chart, with the options its layout has (Q22). */

import { XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { chartOptions } from "../model/chart.ts"
import { fieldLabel, titleField } from "../model/fields.ts"
import { CHART_STATS, CHART_TYPES, type ChartConfig } from "../model/state.ts"
import { useFillHeight } from "./use-fill-height.ts"
import { useViewer } from "./viewer.tsx"

interface Choice {
  value: string
  label: string
}

function Choose(props: {
  label: string
  value: string
  choices: Choice[]
  onChange: (value: string) => void
}): ReactNode {
  return (
    <Field>
      <FieldLabel>{props.label}</FieldLabel>
      <Select
        items={props.choices}
        value={props.value}
        onValueChange={(value) => props.onChange(String(value))}
      >
        <SelectTrigger aria-label={props.label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {props.choices.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

function Checks<T extends string>(props: {
  legend: string
  offered: readonly T[]
  chosen: T[]
  label: (value: T) => string
  onChange: (chosen: T[]) => void
}): ReactNode {
  return (
    <FieldSet>
      <FieldLegend variant="label">{props.legend}</FieldLegend>
      <FieldGroup data-slot="checkbox-group">
        {props.offered.map((value) => (
          <Field key={value} orientation="horizontal">
            <Checkbox
              aria-label={props.label(value)}
              checked={props.chosen.includes(value)}
              onCheckedChange={(on) =>
                props.onChange(
                  on ? [...props.chosen, value] : props.chosen.filter((v) => v !== value),
                )
              }
            />
            <FieldLabel>{props.label(value)}</FieldLabel>
          </Field>
        ))}
      </FieldGroup>
    </FieldSet>
  )
}

const SLICES = [3, 4, 5, 6, 8]

export function ChartPanel({
  config,
  onClose,
}: {
  config: ChartConfig
  onClose: () => void
}): ReactNode {
  const { fields, api, t } = useViewer()
  const [height, fill] = useFillHeight()
  const set = (patch: Partial<ChartConfig>) => void api.setChart(patch)
  const options = chartOptions(config.type)
  const byValue = Object.entries(fields)
    .filter(([key]) => key !== titleField(fields))
    .map(([value, def]) => ({ value, label: fieldLabel(value, def) }))
  const numbers = byValue.filter((c) => fields[c.value]?.type === "number")
  const firstNumber = numbers[0]?.value
  return (
    <aside
      ref={fill}
      aria-label={t("chart.configureTitle")}
      // As tall as the window allows: the panel scrolls, not the page under the chart.
      style={{ maxHeight: height }}
      className="dv-chart-panel"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("chart.configureTitle")}</h3>
        <Button variant="ghost" size="icon-sm" aria-label={t("common.close")} onClick={onClose}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <FieldGroup>
        <Choose
          label={t("chart.type")}
          value={config.type}
          choices={CHART_TYPES.map((value) => ({ value, label: t(`chart.type.${value}`) }))}
          onChange={(type) => set({ type: type as ChartConfig["type"] })}
        />
        <Choose
          label={t("chart.x")}
          value={config.x}
          choices={byValue}
          onChange={(x) => set({ x })}
        />
        {options.group ? (
          <Choose
            label={t("chart.group")}
            value={config.group ?? ""}
            choices={[{ value: "", label: t("chart.noGroup") }, ...byValue]}
            onChange={(group) => set({ group })}
          />
        ) : null}
        {firstNumber ? (
          <Choose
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
            label={t("chart.field")}
            value={config.y.field}
            choices={numbers}
            onChange={(field) => set({ y: { op: config.y.op, field } })}
          />
        ) : null}
        {options.sort ? (
          <Choose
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
            label={t("chart.maxSlices")}
            value={String(config.maxSlices ?? 0)}
            choices={[
              { value: "0", label: t("chart.allSlices") },
              ...SLICES.map((n) => ({ value: String(n), label: String(n) })),
            ]}
            onChange={(n) => set({ maxSlices: Number(n) })}
          />
        ) : null}
        <Checks
          legend={t("chart.flags")}
          offered={options.flags}
          chosen={config.flags}
          label={(flag) => t(`chart.flag.${flag}`)}
          onChange={(flags) => set({ flags })}
        />
        <Checks
          legend={t("chart.stats")}
          offered={CHART_STATS}
          chosen={config.stats}
          label={(stat) => t(`chart.stat.${stat}`)}
          onChange={(stats) => set({ stats })}
        />
      </FieldGroup>
    </aside>
  )
}
