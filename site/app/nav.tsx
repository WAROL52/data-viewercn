"use client"
import Link from "next/link"
import { usePathname } from "next/navigation"

const PAGES = [
  ["/", "Démo"],
  ["/installer/", "Installer"],
  ["/utiliser/", "Utiliser"],
  ["/filtrer/", "Filtrer"],
  ["/serveur/", "Serveur"],
  ["/personnaliser/", "Personnaliser"],
  ["/builder/", "Builder"],
  ["/items/", "Items"],
] as const

export function Nav() {
  const path = usePathname()
  return (
    <nav aria-label="Documentation">
      {PAGES.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
          {label}
        </Link>
      ))}
      <a href="https://github.com/WAROL52/data-viewercn">GitHub</a>
    </nav>
  )
}
