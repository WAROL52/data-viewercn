import type { ReactNode } from "react"
import "./globals.css"

export const metadata = { title: "data-viewercn playground" }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="top">
          <a href="/">Home</a>
          <a href="/ssr">SSR (no JavaScript needed)</a>
          <a href="/csr">CSR (client only)</a>
          <a href="/hybrid">Hybrid (SSR then CSR)</a>
          <a href="/demo">Demo (240 items)</a>
          <a href="/prisma">Prisma (SQLite)</a>
        </nav>
        {children}
      </body>
    </html>
  )
}
