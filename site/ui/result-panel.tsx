"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toCss } from "../builder/generate/css"
import { toProps } from "../builder/generate/props"
import { type BuilderState, setProject } from "../builder/state"
import { GuideView } from "./guide-view"
import { LiveCode } from "./live-code"
import { Segmented } from "./segmented"

const NOTHING = <p className="builder-note">Rien à ajouter : vous n'avez rien changé ici.</p>

export function ResultPanel({
  state,
  onChange,
}: {
  state: BuilderState
  onChange: (state: BuilderState) => void
}) {
  const { dark } = state.project
  const css = toCss(state, { dark })
  const props = toProps(state)
  return (
    <section aria-label="Résultat" className="builder-result">
      <h2>Résultat</h2>
      <Tabs defaultValue="css">
        <TabsList>
          <TabsTrigger value="css">CSS</TabsTrigger>
          <TabsTrigger value="props">Props</TabsTrigger>
          <TabsTrigger value="guide">Guide</TabsTrigger>
        </TabsList>
        <TabsContent value="css">
          <Segmented
            label="Mode sombre de votre projet"
            name="dark"
            value={dark}
            options={[
              ["class", "Classe .dark"],
              ["media", "Préférence du système"],
            ]}
            onChange={(value) => onChange(setProject(state, { dark: value }))}
          />
          {css ? (
            <>
              <p className="builder-note">
                À ajouter dans votre feuille globale, après l'import de{" "}
                <code>data-viewercn.css</code> et après votre thème.
              </p>
              <LiveCode code={css} lang="css" label="Copier le CSS" />
            </>
          ) : (
            NOTHING
          )}
        </TabsContent>
        <TabsContent value="props">
          {props ? <LiveCode code={props} lang="tsx" label="Copier les props" /> : NOTHING}
        </TabsContent>
        <TabsContent value="guide">
          <GuideView state={state} />
        </TabsContent>
      </Tabs>
    </section>
  )
}
