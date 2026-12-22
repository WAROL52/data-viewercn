import Link from "next/link"
import { Suspense } from "react"
import { Viewer } from "../../playground/app/viewer.tsx"
import { calendar, fields, items } from "../../playground/lib/demo-data.ts"
import { Code } from "../ui/code.tsx"

const LAYOUTS = [
  ["table", "Table"],
  ["board", "Board"],
  ["roadmap", "Roadmap"],
  ["chart", "Graphiques"],
  ["dashboard", "Dashboard"],
] as const

export default function Home() {
  return (
    <main>
      <div className="home-head">
        <h1>Des vues de données comme GitHub Projects, dans votre code</h1>
        <p>
          Table, board, roadmap, graphiques et dashboard, copiés dans votre projet par le CLI
          shadcn. La démo ci-dessous tourne dans votre navigateur, sur 240 éléments inventés : rien
          n'est envoyé ni conservé ailleurs.
        </p>
        <Code lang="bash">pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn</Code>
        <nav aria-label="Layouts de la démo" className="layouts">
          <span>Voir la démo en :</span>
          {LAYOUTS.map(([layout, label]) => (
            <Link key={layout} href={{ pathname: "/", query: { layout }, hash: "demo" }}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="demo" id="demo">
        <Suspense fallback={<p>Chargement de la démo…</p>}>
          <Viewer mode="csr" fields={fields} data={items} calendar={calendar} />
        </Suspense>
      </div>
    </main>
  )
}
