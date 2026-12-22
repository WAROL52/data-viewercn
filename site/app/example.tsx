import { readFileSync } from "node:fs"
import path from "node:path"
import { Code } from "../ui/code.tsx"

/**
 * A file of `examples/`, which TypeScript checks with the site, its imports written as they are
 * once the registry has copied the code into a project.
 */
export function Example({ file }: { file: string }) {
  const source = readFileSync(path.join(process.cwd(), "examples", file), "utf8")
  return (
    <Code lang={file.endsWith(".tsx") ? "tsx" : "ts"}>
      {source.replaceAll("../../src/", "@/data-viewercn/").trimEnd()}
    </Code>
  )
}
