"use client"

import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { FieldDef, FieldType, SelectOption } from "../../src/model/fields"
import {
  addField,
  type BuilderData,
  moveField,
  parseSample,
  removeField,
  renameField,
  updateField,
} from "../builder/data"
import { DEFAULT_FIELDS } from "../builder/generate/fields"
import { type BuilderState, setData, setStart, startOf } from "../builder/state"
import { parseColor, toHex } from "../lib/color"

const TYPES: Record<FieldType, string> = {
  text: "Texte",
  number: "Nombre",
  date: "Date",
  select: "Choix",
  boolean: "Oui ou non",
}

/** A name is taken once it is typed whole, not letter by letter. */
function FieldName({ name, onRename }: { name: string; onRename: (next: string) => void }) {
  const [draft, setDraft] = useState(name)
  const commit = () => {
    onRename(draft)
    // A name that was refused gives way to the one that stays.
    setDraft(name)
  }
  return (
    <Input
      aria-label={`Nom du champ ${name}`}
      className="font-mono"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
    />
  )
}

function Choices({
  name,
  options,
  onChange,
}: {
  name: string
  options: SelectOption[]
  onChange: (options: SelectOption[]) => void
}) {
  const set = (at: number, patch: Partial<SelectOption>) =>
    onChange(options.map((option, i) => (i === at ? { ...option, ...patch } : option)))
  return (
    <div className="builder-options">
      {options.map((option, i) => {
        const which = `choix ${i + 1} de ${name}`
        const color = parseColor(option.color ?? "")
        return (
          // Choices have no identity but their place: the value is what is being typed.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          <div key={i} className="builder-option">
            <input
              type="color"
              aria-label={`Couleur du ${which}`}
              value={color ? toHex({ ...color, a: 1 }) : "#000000"}
              data-unset={option.color ? undefined : ""}
              onChange={(event) => set(i, { color: event.target.value })}
            />
            <Input
              aria-label={`Choix ${i + 1} de ${name}`}
              value={option.value}
              onChange={(event) => set(i, { value: event.target.value })}
            />
            <Input
              aria-label={`Libellé du ${which}`}
              placeholder="Libellé"
              value={option.label ?? ""}
              onChange={(event) => set(i, { label: event.target.value })}
            />
            {option.color ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Retirer la couleur du ${which}`}
                onClick={() => set(i, { color: "" })}
              >
                Sans
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Retirer le ${which}`}
              onClick={() => onChange(options.filter((_, j) => j !== i))}
            >
              <XIcon />
            </Button>
          </div>
        )
      })}
      <Button
        variant="outline"
        size="sm"
        aria-label={`Ajouter un choix à ${name}`}
        onClick={() => onChange([...options, { value: `Choix ${options.length + 1}` }])}
      >
        Ajouter un choix
      </Button>
    </div>
  )
}

function Field({
  data,
  name,
  def,
  onChange,
}: {
  data: BuilderData
  name: string
  def: FieldDef
  onChange: (data: BuilderData) => void
}) {
  const set = (patch: Partial<FieldDef>) => onChange(updateField(data, name, patch))
  return (
    <li className="builder-field">
      <div className="builder-field-head">
        <FieldName name={name} onRename={(next) => onChange(renameField(data, name, next))} />
        <select
          aria-label={`Type de ${name}`}
          value={def.type}
          onChange={(event) => set({ type: event.target.value as FieldType })}
        >
          {Object.entries(TYPES).map(([type, text]) => (
            <option key={type} value={type}>
              {text}
            </option>
          ))}
        </select>
      </div>
      <Input
        aria-label={`Libellé de ${name}`}
        placeholder="Libellé"
        value={def.label ?? ""}
        onChange={(event) => set({ label: event.target.value })}
      />
      <div className="builder-field-head">
        <label className="builder-check">
          <input
            type="checkbox"
            aria-label={`${name} modifiable`}
            checked={def.editable !== false}
            onChange={(event) => set({ editable: event.target.checked })}
          />
          Modifiable
        </label>
        <span className="builder-field-actions">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Monter ${name}`}
            onClick={() => onChange(moveField(data, name, -1))}
          >
            <ArrowUpIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Descendre ${name}`}
            onClick={() => onChange(moveField(data, name, 1))}
          >
            <ArrowDownIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Retirer le champ ${name}`}
            onClick={() => onChange(removeField(data, name))}
          >
            <XIcon />
          </Button>
        </span>
      </div>
      {def.type === "select" ? (
        <Choices
          name={name}
          // Data that was read always lists the choices of a choice.
          options={def.options as SelectOption[]}
          onChange={(options) => set({ options })}
        />
      ) : null}
    </li>
  )
}

export function DataPanel({
  state,
  onChange,
  shown,
  onStart,
}: {
  state: BuilderState
  onChange: (state: BuilderState) => void
  /** The view the preview shows, as URL params. */
  shown: string
  onStart: (query: string) => void
}) {
  const { data, start } = state
  const [json, setJson] = useState("")
  const [refused, setRefused] = useState(false)
  const change = (next: BuilderData | null) => onChange(setData(state, next))
  const infer = () => {
    const read = parseSample(json)
    setRefused(!read)
    if (read) change(read)
  }
  const { query, dropped } = startOf(state)
  return (
    <>
      <h3 className="builder-title">Vue de départ</h3>
      <p className="builder-note">
        Réglez l'aperçu avec ses propres menus (layout, colonnes, regroupement, graphique…), puis
        prenez-le comme vue d'arrivée.
      </p>
      <div className="builder-field-actions">
        <Button size="sm" disabled={shown === start} onClick={() => onStart(shown)}>
          Partir de cette vue
        </Button>
        {start ? (
          <Button variant="outline" size="sm" onClick={() => onChange(setStart(state, ""))}>
            Revenir à la vue par défaut
          </Button>
        ) : null}
      </div>
      {start ? (
        <output aria-label="Vue de départ" className="builder-note">
          <code>{query ? `?${query}` : "La vue par défaut."}</code>
          {dropped.length > 0 ? (
            <span>
              {" "}
              Laissé hors du code, faute de champ : {dropped.join(", ")}. Décrivez vos champs, puis
              reprenez la vue.
            </span>
          ) : null}
        </output>
      ) : null}

      <h3 className="builder-title">Champs</h3>
      {data ? (
        <>
          <ul className="builder-fields">
            {Object.entries(data.fields).map(([name, def]) => (
              <Field key={name} data={data} name={name} def={def} onChange={change} />
            ))}
          </ul>
          <div className="builder-field-actions">
            <Button variant="outline" size="sm" onClick={() => change(addField(data))}>
              Ajouter un champ
            </Button>
            <Button variant="outline" size="sm" onClick={() => change(null)}>
              Revenir aux champs d'exemple
            </Button>
          </div>
          {data.sample.length > 0 ? (
            <p className="builder-note">
              {data.sample.length} ligne{data.sample.length > 1 ? "s" : ""} d'exemple, gardées dans
              ce navigateur et jamais écrites dans le résultat.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="builder-note">
            L'aperçu montre des données d'exemple. Décrivez les vôtres, ou collez un extrait de
            votre API.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => change({ fields: DEFAULT_FIELDS, sample: [] })}
          >
            Décrire mes champs
          </Button>
        </>
      )}
      <label className="builder-label" htmlFor="data-sample">
        Exemple en JSON
      </label>
      <textarea
        id="data-sample"
        className="builder-paste"
        rows={5}
        spellCheck={false}
        value={json}
        placeholder='[{ "title": "…", "status": "Todo" }]'
        onChange={(event) => setJson(event.target.value)}
      />
      {refused ? (
        <p role="alert" className="builder-note">
          Ce texte n'est pas une liste d'objets JSON avec des valeurs.
        </p>
      ) : null}
      <Button variant="outline" size="sm" onClick={infer}>
        Déduire les champs
      </Button>
    </>
  )
}
