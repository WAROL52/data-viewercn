"use client"

/** The toolbar (Q6, Q8): layout switch, search and filter, sort and group, built only from ui-sdk components. */
import { Button } from "@ui-sdk/react/button"
import { Input } from "@ui-sdk/react/input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Select,
  SelectClear,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { type ReactNode, useEffect, useState } from "react"
import { fieldLabel } from "../model/fields.ts"
import { LAYOUTS } from "../model/state.ts"
import { useViewer } from "./viewer.tsx"

export function LayoutSwitch(): ReactNode {
  const { state, api, t } = useViewer()
  return (
    <SegmentedControl
      aria-label={t("toolbar.layout")}
      value={state.layout}
      onValueChange={(layout, details) =>
        void api.setLayout(String(layout), { reason: "layout-press", event: details.event })
      }
    >
      <SegmentedControlIndicator />
      {LAYOUTS.map((layout) => (
        <SegmentedControlItem key={layout} value={layout}>
          {t(`layout.${layout}`)}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

export function SearchBox(): ReactNode {
  const { state, api, t } = useViewer()
  const [draft, setDraft] = useState(state.q)
  useEffect(() => setDraft(state.q), [state.q])
  return (
    <search>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          api.setQuery(draft.trim(), { event: event.nativeEvent })
        }}
      >
        <Input
          aria-label={t("search.label")}
          placeholder={t("search.placeholder")}
          value={draft}
          onValueChange={(value) => setDraft(value)}
        />
        {state.q === "" ? null : (
          <Button
            onClick={() => {
              setDraft("")
              api.setQuery("")
            }}
          >
            {t("search.clear")}
          </Button>
        )}
      </form>
    </search>
  )
}

function FieldSelect({
  label,
  clearLabel,
  value,
  onChange,
}: {
  label: string
  clearLabel: string
  value: string | undefined
  onChange: (field: string) => void
}): ReactNode {
  const { fields } = useViewer()
  const items = Object.keys(fields).map((key) => ({
    value: key,
    label: fieldLabel(key, fields[key]),
  }))
  return (
    <Select
      items={items}
      value={value ?? null}
      placeholder={label}
      onValueChange={(next) => onChange(typeof next === "string" ? next : "")}
    >
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectClear aria-label={clearLabel} />
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function SortSelect(): ReactNode {
  const { state, api, t } = useViewer()
  const current = state.sort[0]
  return (
    <FieldSelect
      label={t("toolbar.sortBy")}
      clearLabel={t("toolbar.clear", { field: t("toolbar.sortBy") })}
      value={current?.field}
      onChange={(field) => void api.setSort(field)}
    />
  )
}

export function GroupSelect(): ReactNode {
  const { state, api, t } = useViewer()
  return (
    <FieldSelect
      label={t("toolbar.group")}
      clearLabel={t("toolbar.clear", { field: t("toolbar.group") })}
      value={state.group}
      onChange={(field) => void api.setGroup(field)}
    />
  )
}

export function Toolbar(): ReactNode {
  return (
    <div data-slot="dv-toolbar">
      <LayoutSwitch />
      <SearchBox />
      <SortSelect />
      <GroupSelect />
    </div>
  )
}
