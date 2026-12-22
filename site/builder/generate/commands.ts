/** How each package manager says what the guide asks. */
import type { Project } from "../project"

export interface Commands {
  dlx: string
  add: string
  addDev: string
  run: string
}

export const COMMANDS: Record<Project["manager"], Commands> = {
  pnpm: { dlx: "pnpm dlx", add: "pnpm add", addDev: "pnpm add -D", run: "pnpm run" },
  npm: { dlx: "npx", add: "npm install", addDev: "npm install -D", run: "npm run" },
  yarn: { dlx: "yarn dlx", add: "yarn add", addDev: "yarn add -D", run: "yarn run" },
  bun: { dlx: "bunx --bun", add: "bun add", addDev: "bun add -d", run: "bun run" },
}
