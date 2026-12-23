import type { ReactNode } from "react"
import "./globals.css"

export const metadata = { title: "Acme" }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground">{children}</body>
    </html>
  )
}
