/**
 * The guide of a data-viewercn in a package of a monorepo: the application keeps its own shadcn,
 * whatever its base, and the package has one on UI SDK. `scripts/install/monorepo` installs and
 * drives this setup; `guide.test.ts` holds the files written here to its own.
 */
import type { Project } from "../project"
import type { Commands } from "./commands"
import type { Block, Step } from "./guide"

const FOLDER = "packages/data-views"
const NAME = "@acme/data-views"

const json = (file: string, label: string, value: unknown): Block => ({
  code: `${JSON.stringify(value, null, 2)}\n`,
  lang: "ts",
  label,
  file,
})

function packageStep(project: Project): Step {
  const next = project.framework === "next"
  const exports = {
    "./issues": "./src/issues.tsx",
    "./popups": "./src/data-viewercn/react/popups.ts",
    "./server": "./src/data-viewercn/server/source.ts",
    "./styles.css": "./src/styles.css",
    "./components/ui/*": "./src/components/ui/*.tsx",
    "./lib/*": "./src/lib/*.ts",
    "./hooks/*": "./src/hooks/*.ts",
  }
  const aliases = Object.fromEntries(
    ["components", "ui", "utils", "lib", "hooks"].map((key) => [
      key,
      `${NAME}/${{ ui: "components/ui", utils: "lib/utils" }[key] ?? key}`,
    ]),
  )
  return {
    id: "package",
    title: "Créer le paquet",
    text: [
      `Un paquet à part, ${NAME}, avec son propre shadcn sur UI SDK : l'application garde le sien, quelle que soit sa base. Ses alias portent son nom, jamais « @/ », qui désigne l'application quand elle compile ses sources. Changez « acme » pour le vôtre.`,
      `L'application dépend de "${NAME}": "workspace:*"${next ? ` et le déclare dans transpilePackages de next.config.ts` : ""}.`,
    ],
    blocks: [
      json(`${FOLDER}/package.json`, "Copier le package.json du paquet", {
        name: NAME,
        private: true,
        type: "module",
        exports,
      }),
      json(`${FOLDER}/components.json`, "Copier le components.json du paquet", {
        $schema: "https://ui.shadcn.com/schema.json",
        style: "ui-sdk-nova",
        rsc: true,
        tsx: true,
        tailwind: { config: "", css: "src/styles.css", baseColor: "neutral", cssVariables: true },
        aliases,
        iconLibrary: "lucide",
      }),
      json(`${FOLDER}/tsconfig.json`, "Copier le tsconfig.json du paquet", {
        compilerOptions: {
          jsx: "react-jsx",
          module: "ESNext",
          moduleResolution: "Bundler",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          paths: { [`${NAME}/*`]: ["./src/*"] },
        },
        include: ["src"],
      }),
    ],
  }
}

/** The imports of a file of the package: by their path, from the folder it is in. */
const local = (block: Block, file: string): Block => ({
  ...block,
  file: `${FOLDER}/${file}`,
  code: block.code.replaceAll(
    'from "@/',
    `from "${"../".repeat(file.split("/").length - 2) || "./"}`,
  ),
})

/** The files of the application, which reads the code from the package. */
const outside = (block: Block): Block => ({
  ...block,
  code: block.code
    .replaceAll('"@/data-viewercn/server/source"', `"${NAME}/server"`)
    .replaceAll('"@/components/issues"', `"${NAME}/issues"`),
})

export function isolate(steps: Step[], project: Project, run: Commands): Step[] {
  const change: Record<string, (step: Step) => Step> = {
    install: (step) => ({
      ...step,
      text: [`Depuis le paquet : le code est copié dans ${FOLDER}/src/data-viewercn/.`],
      blocks: step.blocks.map((block) => ({
        ...block,
        code: [
          `cd ${FOLDER}`,
          block.code,
          // The view reads the router of Next: the package says it needs it.
          ...(project.framework === "next" ? [`${run.addDev} next`] : []),
        ].join("\n"),
      })),
    }),
    styles: (step) => ({
      ...step,
      text: [
        "La feuille du paquet dit elle-même où sont ses classes : Tailwind 4 ne lit pas un paquet voisin sans cela. L'application l'importe, après Tailwind.",
      ],
      blocks: [
        {
          code: '@import "./data-viewercn/react/data-viewercn.css";\n@source "./";\n',
          lang: "css",
          label: "Copier la feuille du paquet",
          file: `${FOLDER}/src/styles.css`,
        },
        ...step.blocks.map((block) => ({ ...block, code: `@import "${NAME}/styles.css";\n` })),
      ],
    }),
    fields: (step) => ({
      ...step,
      blocks: step.blocks.map((block) =>
        project.prisma ? outside(block) : local(block, "src/lib/fields.ts"),
      ),
    }),
    view: (step) => ({
      ...step,
      text: [
        ...step.text,
        `Dans un dialogue de l'application (Base UI, Radix), une touche Échap fermerait le dialogue avec le menu ouvert dans la vue. Donnez-lui : onOpenChange={(open, details) => { if (!keepsEscape(details)) setOpen(open) }}, keepsEscape venant de ${NAME}/popups.`,
      ],
      blocks: step.blocks.map((block) => local(block, "src/issues.tsx")),
    }),
    lint: (step) => ({
      ...step,
      blocks: step.blocks.map((block) => ({
        ...block,
        code: block.code.replace(/(src\/)?data-viewercn/, `${FOLDER}/src/data-viewercn`),
      })),
    }),
  }
  return [
    packageStep(project),
    // The package has its shadcn: the application's is left as it is.
    ...steps.filter((step) => step.id !== "shadcn").map((step) => change[step.id]?.(step) ?? step),
  ]
}
