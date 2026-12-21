import Link from "next/link"
import { EXAMPLES } from "./examples.ts"

export const metadata = { title: "Filtrer · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Filtrer</h1>
      <p>
        Le filtre suit celui de GitHub Projects, et s'écrit dans le champ au-dessus de la vue. Il
        reste dans l'URL (<code>q</code>). Chaque exemple ouvre la démo filtrée.
      </p>
      <table>
        <thead>
          <tr>
            <th>Filtre</th>
            <th>Ce qu'il garde</th>
          </tr>
        </thead>
        <tbody>
          {EXAMPLES.map(([q, meaning]) => (
            <tr key={q}>
              <td>
                <Link href={{ pathname: "/", query: { q }, hash: "demo" }}>
                  <code>{q}</code>
                </Link>
              </td>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <code>@me</code> désigne la personne qui lit, quand l'application la donne. Il n'y a pas de
        parenthèses.
      </p>
    </main>
  )
}
