import Link from "next/link"
import { Code } from "../../ui/code.tsx"

export const metadata = { title: "Installer · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Installer</h1>
      <p>
        Il faut un projet React avec l'alias <code>@/</code> et shadcn sur <strong>UI SDK</strong> (
        <code>-b ui-sdk</code>). Attention : Base UI (<code>-b base</code>) est une autre
        bibliothèque, et le code ne compile pas avec.
      </p>
      <h2>Préparer shadcn</h2>
      <p>Dans un projet Next ou Vite existant :</p>
      <Code lang="bash">pnpm dlx shadcn@latest init -b ui-sdk -p nova</Code>
      <p>Ou pour créer un projet Vite prêt à l'emploi :</p>
      <Code lang="bash">pnpm dlx shadcn@latest init -t vite -n mon-app -b ui-sdk -p nova</Code>
      <h2>Tout</h2>
      <Code lang="bash">pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn</Code>
      <h2>Un seul layout</h2>
      <Code lang="bash">pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-table</Code>
      <p>
        Le code arrive dans <code>src/data-viewercn/</code> si le projet a un dossier{" "}
        <code>src/</code>, sinon dans <code>data-viewercn/</code> : <code>@/data-viewercn/…</code>{" "}
        le trouve dans les deux cas. Il est à vous, et se modifie. La liste complète est dans{" "}
        <Link href="/items/">les items</Link>.
      </p>
      <h2>Le lint</h2>
      <p>
        Le code copié est à vous, mais il n'a pas été écrit pour la configuration ESLint de votre
        modèle. Pour qu'elle ne le signale pas, ignorez-le :
      </p>
      <Code lang="ts">{'globalIgnores(["dist", "src/data-viewercn"])'}</Code>
      <p>
        Avec Next, dans <code>eslint.config.mjs</code> :
      </p>
      <Code lang="ts">{'globalIgnores([".next/**", "out/**", "src/data-viewercn/**"])'}</Code>

      <h2>Les styles</h2>
      <p>Importez la feuille de style dans la feuille globale, après Tailwind :</p>
      <p>
        Next (<code>app/globals.css</code>) :
      </p>
      <Code lang="css">@import "../data-viewercn/react/data-viewercn.css";</Code>
      <p>
        Vite (<code>src/index.css</code>) :
      </p>
      <Code lang="css">@import "./data-viewercn/react/data-viewercn.css";</Code>
      <p>
        Ensuite, <Link href="/utiliser/">affichez une première vue</Link>.
      </p>
    </main>
  )
}
