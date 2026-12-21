import Link from "next/link"
import type { ReactNode } from "react"
import { Nav } from "./nav.tsx"
import "./globals.css"

export const metadata = {
  title: "data-viewercn",
  description: "Des vues de données dans l'esprit de GitHub Projects, copiées dans votre projet.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <header className="site-header">
          <strong>
            <Link href="/">data-viewercn</Link>
          </strong>
          <Nav />
        </header>
        {children}
      </body>
    </html>
  )
}
