"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { messageGroups } from "../builder/registry"
import { searchMessages } from "../builder/search"
import {
  type BuilderState,
  builtinMessages,
  canonicalLocale,
  overrides,
  setLocale,
  setMessage,
} from "../builder/state"

/** The list of the hundreds of texts is cut: a search finds the others. */
const SHOWN = 30
const BUILT_IN = [
  ["en", "Anglais (en)"],
  ["fr", "Français (fr)"],
] as const

export function LanguagePanel({
  state,
  onChange,
}: {
  state: BuilderState
  onChange: (state: BuilderState) => void
}) {
  const [query, setQuery] = useState("")
  const [group, setGroup] = useState("")
  const [changedOnly, setChangedOnly] = useState(false)
  const builtIn = BUILT_IN.some(([code]) => code === state.locale)
  const [other, setOther] = useState(() => (builtIn ? undefined : state.locale))
  const changed = overrides(state)
  const count = Object.keys(changed).length
  const found = searchMessages(state, { query, group, changedOnly })
  const texts = builtinMessages(state.locale)
  return (
    <>
      <label className="builder-label">
        Langue des vues
        <select
          value={other === undefined ? state.locale : "autre"}
          onChange={(event) => {
            const picked = event.target.value
            setOther(picked === "autre" ? "" : undefined)
            if (picked !== "autre") onChange(setLocale(state, picked))
          }}
        >
          {BUILT_IN.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
          <option value="autre">Autre langue…</option>
        </select>
      </label>
      {other === undefined ? null : (
        <>
          <label className="builder-label" htmlFor="language-code">
            Code de la langue
            <Input
              id="language-code"
              value={other}
              placeholder="de, pt-BR, ar…"
              onChange={(event) => {
                setOther(event.target.value)
                // Two letters at least: "d" is on the way to "de".
                if (event.target.value.length > 1) onChange(setLocale(state, event.target.value))
              }}
            />
          </label>
          <p className="builder-note">
            {other && !canonicalLocale(other)
              ? "Ce n'est pas un code de langue."
              : "Les textes non traduits restent en anglais ; dates et nombres suivent la langue."}
          </p>
        </>
      )}
      <label className="builder-label" htmlFor="message-search">
        Chercher un texte
        <Input
          id="message-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <label className="builder-label">
        Famille de textes
        <select value={group} onChange={(event) => setGroup(event.target.value)}>
          <option value="">Toutes</option>
          {messageGroups().map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </label>
      <label className="builder-check">
        <input
          type="checkbox"
          checked={changedOnly}
          onChange={(event) => setChangedOnly(event.target.checked)}
        />
        Modifiés seulement
      </label>
      <p className="builder-note" aria-live="polite">
        {count} texte{count > 1 ? "s modifiés" : " modifié"}
      </p>
      {found.length === 0 ? <p className="builder-note">Aucun texte ne correspond.</p> : null}
      {found.slice(0, SHOWN).map((key) => (
        <div className="setting" key={key} data-changed={key in changed || undefined}>
          <label htmlFor={`message-${key}`}>
            <code>{key}</code>
          </label>
          <p lang={state.locale.startsWith("fr") ? "fr" : "en"}>{texts[key]}</p>
          <Input
            id={`message-${key}`}
            value={changed[key] ?? ""}
            placeholder={texts[key]}
            onChange={(event) => onChange(setMessage(state, key, event.target.value))}
          />
        </div>
      ))}
      {found.length > SHOWN ? (
        <p className="builder-note">
          Les {SHOWN} premiers sur {found.length} : précisez la recherche pour voir les autres.
        </p>
      ) : null}
    </>
  )
}
