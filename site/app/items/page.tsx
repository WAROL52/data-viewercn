import registry from "../../../registry.json"
import { Code } from "../../ui/code.tsx"

export const metadata = { title: "Items · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Items du registry</h1>
      <p>Chaque item s'installe avec ce qu'il lui faut.</p>
      <Code lang="bash">pnpm dlx shadcn@latest add WAROL52/data-viewercn/NOM</Code>
      <table>
        <thead>
          <tr>
            <th>Nom</th>
            <th>Contenu</th>
          </tr>
        </thead>
        <tbody>
          {registry.items.map((item) => (
            <tr key={item.name}>
              <td>
                <code>{item.name}</code>
              </td>
              <td lang="en">{item.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}
