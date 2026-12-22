"use client"

import dynamic from "next/dynamic"

const Preview = dynamic(async () => (await import("../../../ui/preview.tsx")).Preview, {
  ssr: false,
  loading: () => <p role="status">Chargement de l'aperçu…</p>,
})

export function PreviewLoader() {
  return <Preview />
}
