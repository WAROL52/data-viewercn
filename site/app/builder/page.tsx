import { BuilderLoader } from "./loader.tsx"

export const metadata = { title: "Builder · data-viewercn" }

export default function Page() {
  return (
    <main>
      <div className="builder-head">
        <h1>Builder</h1>
        <p>
          Réglez le thème et la langue sur les vraies vues, puis copiez ce qui diffère. Tout reste
          dans votre navigateur.
        </p>
      </div>
      <BuilderLoader />
    </main>
  )
}
