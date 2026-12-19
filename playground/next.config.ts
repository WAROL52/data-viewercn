import path from "node:path"
import type { NextConfig } from "next"

// The playground imports the repo's src/ directly, as the files the shadcn CLI would copy.
const config: NextConfig = {
  turbopack: { root: path.join(import.meta.dirname, "..") },
  experimental: { externalDir: true },
}
export default config
