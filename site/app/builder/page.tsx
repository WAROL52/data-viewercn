import { BuilderLoader } from "./loader.tsx"

export const metadata = { title: "Builder · data-viewercn" }

export default function Page() {
  return (
    <main>
      <h1 className="sr-only">Builder</h1>
      <BuilderLoader />
    </main>
  )
}
