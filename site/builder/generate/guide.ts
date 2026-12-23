/** The guide: what to run and what to write, in order, for one project and its settings. */

import type { Fields } from "../../../src/model/fields"
import type { Language } from "../../lib/highlight"
import { CHOICE_KEYS, DEFAULT_CHOICES } from "../choices"
import { shadcnCode } from "../preset"
import type { Layout, Project } from "../project"
import { type BuilderState, importedTheme, overrides, projectFields, startOf } from "../state"
import { style } from "../styles"
import { COMMANDS, type Commands } from "./commands"
import { toCss } from "./css"
import { fieldsFile } from "./fields"
import { chosenFonts, fontPackages, nextFonts } from "./fonts"
import { isolate } from "./isolated"
import { itemsFor, PREFIX } from "./items"
import { serverFiles } from "./server"
import { viewerFile } from "./viewer"

export interface Block {
  code: string
  lang: Language
  /** What it is, for the copy button's name. */
  label: string
  /** The file it goes in. */
  file?: string
}

export interface Step {
  id: string
  title: string
  text: string[]
  blocks: Block[]
}

const command = (code: string, label: string): Block => ({ code, lang: "bash", label })

const paths = ({ framework, srcDir }: Project) => {
  const src = srcDir ? "src/" : ""
  return {
    src,
    globals: framework === "next" ? `${src}app/globals.css` : `${src}index.css`,
    // From the global stylesheet: beside app/ for Next, beside index.css for Vite.
    styles: `${framework === "next" ? "../" : "./"}data-viewercn/react/data-viewercn.css`,
  }
}

function shadcn(state: BuilderState, run: Commands): Step[] {
  const { project, choices } = state
  const chosen = CHOICE_KEYS.some((key) => choices[key] !== DEFAULT_CHOICES[key])
  const look = style(choices.style)?.label
  if (project.shadcn === "ui-sdk") {
    // The palette is in the stylesheet already: only a style changes the components themselves.
    if (choices.style === DEFAULT_CHOICES.style) return []
    return [
      {
        id: "shadcn",
        title: "Donner le même style à vos composants",
        text: [
          `Les composants de components/ui sont à vous : apply les réécrit au style ${look}. Faites un commit avant.`,
        ],
        blocks: [
          command(
            `${run.dlx} shadcn@latest apply ${shadcnCode(choices)}`,
            "Copier la commande shadcn",
          ),
        ],
      },
    ]
  }
  return [
    {
      id: "shadcn",
      title: "Préparer shadcn sur UI SDK",
      text: [
        project.shadcn === "none"
          ? "data-viewercn s'appuie sur les composants shadcn construits sur UI SDK. Installez-les :"
          : "Votre shadcn est sur une autre base (Base UI ou Radix) : data-viewercn ne compile pas avec. Passer sur UI SDK remplace les composants de components/ui : faites un commit avant.",
        ...(chosen ? [`La commande porte votre choix : style ${look}, couleurs et police.`] : []),
      ],
      blocks: [
        command(
          `${run.dlx} shadcn@latest init -b ui-sdk -p ${chosen ? shadcnCode(choices) : "nova"}`,
          "Copier la commande shadcn",
        ),
      ],
    },
  ]
}

function fonts(state: BuilderState, run: Commands): Step[] {
  const chosen = chosenFonts(state)
  if (chosen.length === 0) return []
  const { framework } = state.project
  const { globals } = paths(state.project)
  const layout = `${paths(state.project).src}app/layout.tsx`
  return [
    {
      id: "fonts",
      title: "Charger les polices",
      text: [
        framework === "next"
          ? "Avec next/font, dans le layout racine. La feuille de style du thème nomme ces variables."
          : `Installez-les, puis importez-les dans ${globals}.`,
      ],
      blocks:
        framework === "next"
          ? [{ code: nextFonts(chosen), lang: "tsx", label: "Copier les polices", file: layout }]
          : [
              command(
                `${run.add} ${fontPackages(chosen).join(" ")}`,
                "Copier la commande des polices",
              ),
              {
                code: fontPackages(chosen)
                  .map((name) => `@import "${name}";\n`)
                  .join(""),
                lang: "css",
                label: "Copier les imports des polices",
                file: globals,
              },
            ],
    },
  ]
}

const PRISMA_CONFIG = `import { defineConfig } from "prisma/config"

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" },
})
`

function prisma(project: Project, run: Commands): Step[] {
  if (!project.prisma) return []
  const commands = [
    `${run.add} @prisma/client@7 @prisma/adapter-better-sqlite3 @tanstack/react-query zod`,
    `${run.addDev} prisma@7`,
    // pnpm asks before a package runs its build script.
    ...(project.manager === "pnpm" ? ["pnpm approve-builds"] : []),
  ]
  return [
    {
      id: "prisma",
      title: "Préparer Prisma",
      text: ["Prisma 7, pas la 8. L'exemple est pour SQLite : prenez l'adaptateur de votre base."],
      blocks: [
        command(commands.join("\n"), "Copier les commandes Prisma"),
        {
          code: PRISMA_CONFIG,
          lang: "ts",
          label: "Copier prisma.config.ts",
          file: "prisma.config.ts",
        },
      ],
    },
  ]
}

function install(project: Project, run: Commands): Step {
  const items = itemsFor(project).map((item) => `${PREFIX}${item}`)
  return {
    id: "install",
    title: "Installer data-viewercn",
    text: [
      `Le code est copié dans ${paths(project).src}data-viewercn/ : il est à vous.`,
      ...(project.layouts.length < 5
        ? [
            "Seuls les layouts choisis sont installés. Le menu « Vue » les propose quand même tous : un layout absent affiche le premier installé.",
          ]
        : []),
    ],
    blocks: [
      command(
        `${run.dlx} shadcn@latest add ${items.join(" ")}`,
        "Copier la commande d'installation",
      ),
    ],
  }
}

function styles(state: BuilderState): Step {
  const { globals, styles: from } = paths(state.project)
  const charts = Object.keys(importedTheme(state).light).filter((name) => /^--chart-\d$/.test(name))
  return {
    id: "styles",
    title: "Importer la feuille de style",
    text: [
      `Dans ${globals}, après Tailwind et vos imports.`,
      ...(charts.length > 0
        ? [
            `Votre thème définit ${charts.join(", ")} : ces couleurs remplacent la palette des graphiques de data-viewercn.`,
          ]
        : []),
    ],
    blocks: [
      { code: `@import "${from}";\n`, lang: "css", label: "Copier l'import", file: globals },
    ],
  }
}

function theme(state: BuilderState): Step[] {
  const css = toCss(state, { dark: state.project.dark })
  if (!css) return []
  const { globals } = paths(state.project)
  return [
    {
      id: "theme",
      title: "Appliquer votre thème",
      text: [`Seulement ce qui diffère, à la fin de ${globals}.`],
      blocks: [{ code: css, lang: "css", label: "Copier le thème", file: globals }],
    },
  ]
}

function fields(project: Project, described: Fields): Step {
  if (!project.prisma) {
    const file = `${paths(project).src}lib/fields.ts`
    return {
      id: "fields",
      title: "Décrire les champs",
      text: ["Cinq types : text, number, date, select et boolean. Chaque élément a un id."],
      blocks: [{ code: fieldsFile(described), lang: "ts", label: "Copier les champs", file }],
    }
  }
  return {
    id: "fields",
    title: "Exposer la source et les routes",
    text: [
      "Le schéma dit ce qui sort du serveur. Remplacez db.issue, la règle de visibilité et userOf par les vôtres.",
      ...(project.framework === "next"
        ? []
        : ["Sans Next, branchez les deux gestionnaires derrière votre serveur."]),
    ],
    blocks: serverFiles(project, described).map(({ path, code }) => ({
      code,
      lang: path.endsWith(".tsx") ? "tsx" : "ts",
      label: `Copier ${path}`,
      file: path,
    })),
  }
}

function view(state: BuilderState): Step {
  const { project } = state
  const opened = new URLSearchParams(startOf(state).query).get("layout") as Layout | null
  const file = `${paths(project).src}components/issues.tsx`
  return {
    id: "view",
    title: "Afficher la vue",
    text: [
      project.prisma && project.framework === "next"
        ? "La page app/issues/page.tsx donne les champs au composant."
        : "Utilisez <Issues data={…} /> dans une page, avec vos éléments.",
      ...(opened && !project.layouts.includes(opened)
        ? [
            `La vue de départ demande ${opened}, mais ${opened} n'est pas parmi les layouts choisis.`,
          ]
        : []),
      ...(project.i18n === "none"
        ? []
        : [
            `Les textes passent par ${project.i18n}, sous les clés du dictionnaire ; ceux que vous n'avez pas restent ceux de data-viewercn.`,
          ]),
    ],
    blocks: [{ code: viewerFile(project, state), lang: "tsx", label: "Copier le composant", file }],
  }
}

function lint(project: Project): Step {
  const folder = `${paths(project).src}data-viewercn`
  const ignored =
    project.framework === "next"
      ? `globalIgnores([".next/**", "out/**", "${folder}/**"])`
      : `globalIgnores(["dist", "${folder}"])`
  return {
    id: "lint",
    title: "Tenir le lint à l'écart",
    text: [
      "Le code copié n'a pas été écrit pour la configuration ESLint de votre modèle. Dans eslint.config.mjs :",
    ],
    blocks: [
      { code: `${ignored}\n`, lang: "ts", label: "Copier la règle", file: "eslint.config.mjs" },
    ],
  }
}

function check(state: BuilderState, run: Commands): Step {
  const { project } = state
  const changed = Object.keys(overrides(state)).length
  return {
    id: "check",
    title: "Vérifier",
    text: [
      "La compilation passe, puis dans le navigateur :",
      `ajoutez ?layout=${project.layouts.at(-1)} à l'adresse, et la vue suit ;`,
      `passez en mode sombre (${project.dark === "class" ? "classe .dark" : "préférence du système"}) : aucun texte ne devient illisible ;`,
      ...(state.locale === "en" && changed === 0
        ? []
        : [`les textes, les dates et les nombres sont en « ${state.locale} ».`]),
    ],
    blocks: [command(`${run.run} build`, "Copier la commande de vérification")],
  }
}

export function guide(state: BuilderState): Step[] {
  const { project } = state
  const run = COMMANDS[project.manager]
  const steps = [
    ...shadcn(state, run),
    ...prisma(project, run),
    install(project, run),
    styles(state),
    ...fonts(state, run),
    ...theme(state),
    fields(project, projectFields(state)),
    view(state),
    lint(project),
    check(state, run),
  ]
  return project.placement === "package" ? isolate(steps, project, run) : steps
}

/** Whole steps as Markdown: to keep, or to hand to someone else. */
export const guideMarkdown = (steps: Step[]): string =>
  steps
    .map((step) =>
      [
        `## ${step.title}`,
        ...step.text,
        ...step.blocks.map(
          (block) =>
            `${block.file ? `\`${block.file}\`\n\n` : ""}\`\`\`${block.lang}\n${block.code.replace(/\n$/, "")}\n\`\`\``,
        ),
      ].join("\n\n"),
    )
    .join("\n\n")
    .concat("\n")
