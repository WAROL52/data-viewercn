import type { ReactNode } from "react"
import { Header } from "./header.tsx"
import "./globals.css"

export const metadata = {
  title: "data-viewercn",
  description: "Des vues de données dans l'esprit de GitHub Projects, copiées dans votre projet.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <Header />
        {children}
      </body>
    </html>
  )
}
