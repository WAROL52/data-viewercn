"use client"

/** What a field with a fixed list of values offers while it is typed in: its options. */
import type { ReactNode } from "react"
import type { FieldDef, SelectOption } from "../model/fields"

/** The id of the list of a field's choices, for an input's `list`; nothing for a free field. */
export const choicesId = (def: FieldDef | undefined, id: string): string | undefined =>
  def?.type === "select" ? id : undefined

export function Choices({ def, id }: { def: FieldDef | undefined; id: string }): ReactNode {
  if (def?.type !== "select") return null
  return (
    <datalist id={id}>
      {(def.options as SelectOption[]).map((option) => (
        <option key={option.value} value={option.label ?? option.value} />
      ))}
    </datalist>
  )
}
