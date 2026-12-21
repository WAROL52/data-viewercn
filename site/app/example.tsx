import { readFileSync } from "node:fs"
import path from "node:path"
import { Code } from "./code.tsx"

/**
 * A file of `examples/`, which TypeScript checks with the site, its imports written as they are
 * once the registry has copied the code into a project.
 */
export function Example({ file }: { file: string }) {
  const source = readFileSync(path.join(process.cwd(), "examples", file), "utf8")
  return <Code>{source.replaceAll("../../src/", "@/data-viewercn/").trimEnd()}</Code>
}
