"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type CssOptions, toCss } from "../builder/generate/css"
import { toProps } from "../builder/generate/props"
import type { BuilderState } from "../builder/state"
import { LiveCode } from "./live-code"
import { Segmented } from "./segmented"

const NOTHING = <p className="builder-note">Rien à ajouter : vous n'avez rien changé ici.</p>

export function ResultPanel({ state }: { state: BuilderState }) {
  const [dark, setDark] = useState<Required<CssOptions>["dark"]>("class")
  const css = toCss(state, { dark })
  const props = toProps(state)
  return (
    <section aria-label="Résultat" className="builder-result">
      <h2>Résultat</h2>
      <Tabs defaultValue="css">
        <TabsList>
          <TabsTrigger value="css">CSS</TabsTrigger>
          <TabsTrigger value="props">Props</TabsTrigger>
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
            onChange={setDark}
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
      </Tabs>
    </section>
  )
}
