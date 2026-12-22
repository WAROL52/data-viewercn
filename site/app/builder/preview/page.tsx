import "./fonts.css"
import { PreviewLoader } from "./loader.tsx"

export const metadata = { title: "Aperçu · data-viewercn", robots: { index: false } }

export default function Page() {
  return (
    <main className="preview-page">
      <PreviewLoader />
    </main>
  )
}
