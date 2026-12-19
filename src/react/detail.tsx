"use client"

/** Item detail (Q7): a drawer driven by `item=<id>` in the URL, with every field editable and previous/next. */
import { Button } from "@ui-sdk/react/button"
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer"
import { Input } from "@ui-sdk/react/input"
import { type ReactNode, useState } from "react"
import { fieldLabel, type Item, itemTitle, valueKey } from "../model/fields.ts"
import { cellText, isEditable, parseCell } from "../model/table.ts"
import { useViewer } from "./viewer.tsx"

function FieldRow({ item, field }: { item: Item; field: string }): ReactNode {
  const { fields, locale, commit, editable, t } = useViewer()
  const def = fields[field]
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const label = fieldLabel(field, def)
  if (!def || !editable || !isEditable(def))
    return (
      <div className="dv-field">
        <dt>{label}</dt>
        <dd>{cellText(def, item[field], locale) || t("common.noValue")}</dd>
      </div>
    )
  const save = async (): Promise<void> => {
    if (draft === null) return
    const parsed = parseCell(def, draft)
    if (!parsed.ok) {
      setError(t(parsed.error, parsed.params))
      return
    }
    setError(undefined)
    const refused = await commit(item, { [field]: parsed.value })
    if (refused) setError(refused)
    else setDraft(null)
  }
  return (
    <div className="dv-field">
      <dt>{label}</dt>
      <dd>
        <Input
          aria-label={t("common.edit", { field: label })}
          aria-invalid={error ? true : undefined}
          value={draft ?? valueKey(def, item[field])}
          onValueChange={(value) => setDraft(value)}
          onBlur={() => void save()}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save()
          }}
        />
        {error ? <span role="alert">{error}</span> : null}
      </dd>
    </div>
  )
}

export function ItemDetail(): ReactNode {
  const { fields, state, result, api, t } = useViewer()
  const index = result.items.findIndex((i) => String(i.id) === state.item)
  const item = result.items[index]
  const neighbour = (offset: number): Item | undefined => result.items[index + offset]
  return (
    <Drawer open={item !== undefined} onOpenChange={(open) => !open && void api.closeItem()}>
      <DrawerBackdrop />
      <DrawerContent>
        {item ? (
          <>
            <DrawerTitle>{itemTitle(item, fields)}</DrawerTitle>
            <DrawerDescription>
              {t("detail.description", { id: String(item.id) })}
            </DrawerDescription>
            <div data-slot="dv-detail-nav">
              <Button
                disabled={!neighbour(-1)}
                onClick={() => void api.openItem(String(neighbour(-1)?.id))}
              >
                {t("detail.prev")}
              </Button>
              <Button
                disabled={!neighbour(1)}
                onClick={() => void api.openItem(String(neighbour(1)?.id))}
              >
                {t("detail.next")}
              </Button>
            </div>
            <dl>
              {Object.keys(fields).map((field) => (
                <FieldRow key={`${item.id}-${field}`} item={item} field={field} />
              ))}
            </dl>
            <DrawerClose>{t("common.close")}</DrawerClose>
          </>
        ) : null}
      </DrawerContent>
    </Drawer>
  )
}
