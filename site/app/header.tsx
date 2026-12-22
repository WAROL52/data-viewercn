"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Nav } from "./nav.tsx"

export function Header() {
  // The preview is a page inside another: it has the views and nothing else.
  if (usePathname().startsWith("/builder/preview")) return null
  return (
    <header className="site-header">
      <strong>
        <Link href="/">data-viewercn</Link>
      </strong>
      <Nav />
    </header>
  )
}
