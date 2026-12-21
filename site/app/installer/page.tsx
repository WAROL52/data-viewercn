import Link from "next/link"
import { Code } from "../code.tsx"

export const metadata = { title: "Installer · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Installer</h1>
      <p>
        Il faut un projet React avec shadcn en base UI SDK et l'alias <code>@/</code>.
      </p>
      <h2>Tout</h2>
      <Code>pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn</Code>
      <h2>Un seul layout</h2>
      <Code>pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-table</Code>
      <p>
        Le code arrive dans <code>data-viewercn/</code> à la racine du projet : il est à vous, et se
        modifie. La liste complète est dans <Link href="/items/">les items</Link>.
      </p>
      <h2>Les styles</h2>
      <p>Importez la feuille de style dans la feuille globale, après Tailwind :</p>
      <Code>@import "../data-viewercn/react/data-viewercn.css";</Code>
      <p>
        Le chemin est relatif à votre feuille globale : adaptez-le à son emplacement. Ensuite,{" "}
        <Link href="/utiliser/">affichez une première vue</Link>.
      </p>
    </main>
  )
}
