"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type ContrastWarning, resolveColor } from "../builder/contrast"
import { type Mode, type Setting, setting } from "../builder/registry"
import { type BuilderState, effective, isChanged, resetValue, setValue } from "../builder/state"
import { toHex } from "../lib/color"

const FONTS = [
  ["", "Celle de la page"],
  ["system-ui, sans-serif", "Système"],
  ["ui-sans-serif, Inter, Roboto, sans-serif", "Sans (Inter, Roboto)"],
  ["Georgia, serif", "Serif"],
  ["ui-monospace, monospace", "Chasse fixe"],
] as const

export interface SettingFieldProps {
  setting: Setting
  state: BuilderState
  mode: Mode
  onChange: (state: BuilderState) => void
  warnings: ContrastWarning[]
}

const decimal = (n: number): string => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })

/** What is typed stays in the field until the field is left, even when it can't be a value yet. */
function TextValue({
  id,
  value,
  placeholder,
  onChange,
}: {
  id: string
  value: string
  placeholder?: string
  onChange: (value: string) => void
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <Input
      id={id}
      value={draft ?? value}
      {...(placeholder ? { placeholder } : {})}
      spellCheck={false}
      onChange={(event) => {
        setDraft(event.target.value)
        onChange(event.target.value)
      }}
      onBlur={() => setDraft(undefined)}
    />
  )
}

export function SettingField({ setting: s, state, mode, onChange, warnings }: SettingFieldProps) {
  const value = effective(state, s.id, mode)
  const set = (next: string) => onChange(setValue(state, s.id, mode, next))
  const id = `setting-${s.id}`
  const color = s.control === "color" ? resolveColor(state, value, mode) : undefined
  return (
    <div className="setting" data-changed={isChanged(state, s.id, mode) || undefined}>
      <label htmlFor={id}>{s.label}</label>
      {s.help ? <p>{s.help}</p> : null}
      <div>
        {s.control === "color" ? (
          <input
            type="color"
            aria-label={`${s.label} : pipette`}
            value={color ? toHex(color) : "#000000"}
            onChange={(event) => set(event.target.value)}
          />
        ) : null}
        {s.range ? (
          <input
            type="range"
            aria-label={`${s.label} : curseur`}
            min={s.range[0]}
            max={s.range[1]}
            step={0.0625}
            value={Number.parseFloat(value) || 0}
            onChange={(event) => set(`${event.target.value}rem`)}
          />
        ) : null}
        {s.control === "font" ? (
          <select
            aria-label={`${s.label} : liste`}
            value={value}
            onChange={(event) =>
              event.target.value ? set(event.target.value) : onChange(resetValue(state, s.id, mode))
            }
          >
            {FONTS.map(([stack, name]) => (
              <option key={name} value={stack}>
                {name}
              </option>
            ))}
            {FONTS.some(([stack]) => stack === value) ? null : (
              <option value={value}>{value}</option>
            )}
          </select>
        ) : null}
        <TextValue
          // The other mode has its own draft.
          key={mode}
          id={id}
          value={value}
          {...(s.control === "font" ? { placeholder: '"Ma police", sans-serif' } : {})}
          onChange={set}
        />
        {isChanged(state, s.id, mode) ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remettre : ${s.label}`}
            onClick={() => onChange(resetValue(state, s.id, mode))}
          >
            ↺
          </Button>
        ) : null}
      </div>
      {warnings.map((w) => (
        <p key={w.against} className="setting-warning">
          Contraste {decimal(w.ratio)}:1 sur {setting(w.against)?.label} : il en faut{" "}
          {decimal(w.min)}:1.
        </p>
      ))}
    </div>
  )
}
