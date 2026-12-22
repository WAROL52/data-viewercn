"use client"

import { checkContrasts } from "../builder/contrast"
import { GROUPS, type GroupId, type Mode, SETTINGS } from "../builder/registry"
import { type BuilderState, isChanged } from "../builder/state"
import { SettingField } from "./setting-field"

export function ThemePanel({
  state,
  mode,
  onChange,
}: {
  state: BuilderState
  mode: Mode
  onChange: (state: BuilderState) => void
}) {
  const warnings = checkContrasts(state)
  const here = warnings.filter((w) => w.mode === mode)
  return (
    <>
      <p className="builder-note">
        Vous réglez le mode {mode === "light" ? "clair" : "sombre"} : choisissez-le au-dessus de
        l'aperçu. Les hauteurs et les arrondis sont communs aux deux.
      </p>
      <output aria-label="Contrastes" className="builder-note">
        {warnings.length === 0
          ? "Tous les contrastes vérifiés passent."
          : `${warnings.length} contraste${warnings.length > 1 ? "s insuffisants" : " insuffisant"} (WCAG 2.2), ${here.length} dans ce mode.`}
      </output>
      {(Object.entries(GROUPS) as [GroupId, string][]).map(([group, label]) => {
        const settings = SETTINGS.filter((s) => s.group === group)
        const changed = settings.filter((s) => isChanged(state, s.id, mode)).length
        return (
          <details key={group} open={group === "theme"}>
            <summary>
              {label}
              {changed > 0 ? <span> ({changed})</span> : null}
            </summary>
            {settings.map((s) => (
              <SettingField
                key={s.id}
                setting={s}
                state={state}
                mode={mode}
                onChange={onChange}
                warnings={here.filter((w) => w.id === s.id)}
              />
            ))}
          </details>
        )
      })}
    </>
  )
}
