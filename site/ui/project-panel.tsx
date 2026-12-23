"use client"

import { Button } from "@/components/ui/button"
import { resolveColor } from "../builder/contrast"
import { LAYOUTS, type Layout, type Project } from "../builder/project"
import { SETTINGS } from "../builder/registry"
import { type BuilderState, effective, importedTheme, setProject, setTheme } from "../builder/state"
import { Segmented } from "./segmented"

const LAYOUT_NAMES: Record<Layout, string> = {
  table: "Table",
  board: "Board",
  roadmap: "Roadmap",
  chart: "Graphiques",
  dashboard: "Dashboard",
}

const EXTRAS = [
  ["slice", "Panneau de répartition"],
  ["actions", "Boutons d'en-tête"],
  ["savedViews", "Vues enregistrées"],
] as const

/** The imported colors that no one here can read: kept as they are, and not checked. */
function unread(state: BuilderState): string[] {
  const imported = importedTheme(state)
  return SETTINGS.filter((s) => s.control === "color" && s.variable).flatMap((s) =>
    (["light", "dark"] as const).flatMap((mode) => {
      const name = s.variable as string
      const said = imported[mode][name]
      return said && !resolveColor(state, effective(state, s.id, mode), mode)
        ? [`${name} : ${said}`]
        : []
    }),
  )
}

export function ProjectPanel({
  state,
  onChange,
}: {
  state: BuilderState
  onChange: (state: BuilderState) => void
}) {
  const { project } = state
  const set = (patch: Partial<Project>) => onChange(setProject(state, patch))
  const imported = importedTheme(state)
  const read = new Set([...Object.keys(imported.light), ...Object.keys(imported.dark)]).size
  const unreadable = state.theme ? [...new Set(unread(state))] : []
  return (
    <>
      <div className="builder-choices">
        <Segmented
          titled
          label="Framework"
          name="framework"
          value={project.framework}
          options={[
            ["next", "Next"],
            ["vite", "Vite"],
          ]}
          onChange={(framework) => set({ framework })}
        />
        <Segmented
          titled
          label="Où l'installer"
          name="placement"
          value={project.placement}
          options={[
            ["app", "Dans l'application"],
            ["package", "Paquet isolé (monorepo)"],
          ]}
          onChange={(placement) => set({ placement })}
        />
        <Segmented
          titled
          label="Dossier src/"
          name="srcDir"
          value={project.srcDir ? "src" : "flat"}
          options={[
            ["src", "Avec src/"],
            ["flat", "Sans src/"],
          ]}
          onChange={(value) => set({ srcDir: value === "src" })}
        />
        <Segmented
          titled
          label="Gestionnaire de paquets"
          name="manager"
          value={project.manager}
          options={[
            ["pnpm", "pnpm"],
            ["npm", "npm"],
            ["yarn", "yarn"],
            ["bun", "bun"],
          ]}
          onChange={(manager) => set({ manager })}
        />
        <Segmented
          titled
          label="shadcn"
          name="shadcn"
          value={project.shadcn}
          options={[
            ["none", "Pas de shadcn"],
            ["ui-sdk", "Déjà sur UI SDK"],
            ["other", "Sur une autre base"],
          ]}
          onChange={(shadcn) => set({ shadcn })}
        />
        <Segmented
          titled
          label="Données"
          name="prisma"
          value={project.prisma ? "prisma" : "client"}
          options={[
            ["client", "Dans le navigateur"],
            ["prisma", "Avec Prisma"],
          ]}
          onChange={(value) => set({ prisma: value === "prisma" })}
        />
      </div>
      <fieldset className="builder-group">
        <legend>Layouts</legend>
        {LAYOUTS.map((layout) => (
          <label className="builder-check" key={layout}>
            <input
              type="checkbox"
              checked={project.layouts.includes(layout)}
              // One has to stay.
              disabled={project.layouts.length === 1 && project.layouts[0] === layout}
              onChange={(event) =>
                set({
                  layouts: event.target.checked
                    ? [...project.layouts, layout]
                    : project.layouts.filter((l) => l !== layout),
                })
              }
            />
            {LAYOUT_NAMES[layout]}
          </label>
        ))}
      </fieldset>
      <fieldset className="builder-group">
        <legend>En plus</legend>
        {EXTRAS.map(([key, name]) => (
          <label className="builder-check" key={key}>
            <input
              type="checkbox"
              checked={project[key]}
              onChange={(event) => set({ [key]: event.target.checked })}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <label className="builder-label" htmlFor="project-i18n">
        Bibliothèque de traduction
        <select
          id="project-i18n"
          value={project.i18n}
          onChange={(event) => set({ i18n: event.target.value as Project["i18n"] })}
        >
          <option value="none">Aucune</option>
          <option value="i18next">i18next</option>
          <option value="next-intl">next-intl</option>
        </select>
      </label>
      <label className="builder-label" htmlFor="project-theme">
        Votre feuille de style
      </label>
      <p className="builder-note">
        Collez vos <code>:root</code> et <code>.dark</code> : le builder part d'eux et n'écrit que
        la différence. Rien n'est envoyé.
      </p>
      <textarea
        id="project-theme"
        className="builder-paste"
        rows={8}
        spellCheck={false}
        value={state.theme}
        placeholder={":root {\n  --primary: oklch(0.6 0.2 250);\n}"}
        onChange={(event) => onChange(setTheme(state, event.target.value))}
      />
      {state.theme ? (
        <>
          <output aria-label="Ce qui a été lu" className="builder-note">
            <span>
              {read} variable{read > 1 ? "s lues" : " lue"}.
            </span>
            {imported.refused.length > 0 ? (
              <span> Refusées : {imported.refused.join(", ")}.</span>
            ) : null}
            {imported.ignored.length > 0 ? (
              <span> Règles laissées de côté : {imported.ignored.join(", ")}.</span>
            ) : null}
            {unreadable.length > 0 ? (
              <span>
                {" "}
                Gardées telles quelles, contraste non vérifié : {unreadable.join(" ; ")}.
              </span>
            ) : null}
          </output>
          <Button variant="outline" size="sm" onClick={() => onChange(setTheme(state, ""))}>
            Retirer ce thème
          </Button>
        </>
      ) : null}
    </>
  )
}
