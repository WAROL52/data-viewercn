import Link from "next/link"
import { Example } from "../example.tsx"

export const metadata = { title: "Utiliser · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Utiliser</h1>
      <p>Une vue a besoin de trois choses : des champs, des éléments et un état.</p>

      <h2>Décrire les champs</h2>
      <p>
        Cinq types : <code>text</code>, <code>number</code>, <code>date</code>, <code>select</code>{" "}
        et <code>boolean</code>. Une date s'écrit <code>AAAA-MM-JJ</code>. Chaque élément a un{" "}
        <code>id</code>.
      </p>
      <Example file="fields.ts" />

      <h2>Afficher la vue</h2>
      <p>
        <code>useViewState</code> garde l'état dans l'URL, à travers le routeur de votre application
        : une vue se partage par son lien. Cet exemple est pour Next.
      </p>
      <Example file="viewer.tsx" />
      <p>
        <code>Toolbar</code> porte le filtre et le réglage de la vue, <code>Layouts</code> affiche
        le layout choisi, <code>ItemDetail</code> ouvre un élément.
      </p>

      <h2>Ensuite</h2>
      <ul>
        <li>
          <Link href="/filtrer/">La syntaxe du filtre</Link>
        </li>
        <li>
          <Link href="/serveur/">Filtrer et paginer sur le serveur</Link>
        </li>
      </ul>
    </main>
  )
}
