# data-viewercn

[![CI](https://github.com/WAROL52/data-viewercn/actions/workflows/ci.yml/badge.svg)](https://github.com/WAROL52/data-viewercn/actions/workflows/ci.yml)

Des vues de données dans l'esprit de GitHub Projects (Table, Board, Roadmap, Chart, Dashboard), distribuées comme code source par un registry shadcn : le code est copié dans votre projet, et il est à vous.

- Les cinq layouts, les onglets de vues et le filtre (`status:done -assignee:@me`).
- Tout l'état d'une vue est dans l'URL : une vue se partage par son lien.
- Tout se fait au clavier et peut être piloté par un agent (primitives UI SDK).
- Les données sont traitées dans le navigateur, ou par le serveur avec l'adaptateur Prisma.

**[Documentation et démo en ligne](https://warol52.github.io/data-viewercn/)** · [builder](https://warol52.github.io/data-viewercn/builder/) · [thème, couleurs et langue](https://warol52.github.io/data-viewercn/personnaliser/)

Le projet est jeune (version 0) : les API peuvent encore changer.

## Installer

Il faut un projet React avec l'alias `@/` et shadcn sur **UI SDK** (`-b ui-sdk`). Base UI (`-b base`) est une autre bibliothèque : le code ne compile pas avec.

```sh
# shadcn sur UI SDK, dans un projet Next ou Vite
pnpm dlx shadcn@latest init -b ui-sdk -p nova
# ou un projet Vite neuf : pnpm dlx shadcn@latest init -t vite -n mon-app -b ui-sdk -p nova

# tout
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn

# ou un seul layout
pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-table
```

Le code arrive dans `src/data-viewercn/` si le projet a un dossier `src/`, sinon dans `data-viewercn/`. Importez `data-viewercn/react/data-viewercn.css` dans la feuille de style globale. La liste des items est dans [`registry.json`](registry.json).

Le [builder](https://warol52.github.io/data-viewercn/builder/) écrit ces étapes pour votre projet. Vous choisissez un style de shadcn (Vega à Rhea), des couleurs et des polices comme sur `ui.shadcn.com/create`, partez au besoin de votre thème, réglez langue, champs et vue de départ, puis copiez les commandes et les fichiers exacts. Toute la configuration tient dans un code de preset.

## Utiliser

```tsx
const [value, onValueChange] = useViewState(fields, { search, navigate })

<DataViewer aria-label="Issues" fields={fields} items={items} value={value} onValueChange={onValueChange}>
  <Toolbar />
  <Layouts />
  <ItemDetail />
</DataViewer>
```

`search` et `navigate` viennent de votre routeur. Des exemples complets sont dans [`playground/app`](playground/app).

## Côté serveur, avec Prisma

Les items `data-viewercn-prisma` et `data-viewercn-query` déplacent filtre, tri, pagination et comptes sur le serveur. Un schéma zod dit ce qui peut sortir, `scope` dit quelles lignes chacun voit.

```ts
const source = createPrismaSource({
  model: db.issue,
  schema: z.object({ id: z.number(), title: z.string(), assignee: z.string().nullable() }),
  columns: { assignee: "assignee.name" },
  scope: ({ userId }) => ({ project: { members: { some: { id: userId } } } }),
})
const page = await source.query(await request.json(), { userId })
```

Détails et limites : [`docs/prisma-adapter-design.md`](docs/prisma-adapter-design.md). Testé avec Prisma 7 sur SQLite et PostgreSQL 18.

## Skill pour agents

Un skill apprend à un agent (Claude Code, Cursor, Codex…) à installer data-viewercn proprement, à l'intégrer à React et à Prisma, à choisir entre SSR, CSR et hybride, à le personnaliser, à régler la performance et à piloter l'interface dans un navigateur. Il s'installe avec [skills.sh](https://www.skills.sh/) :

```sh
npx skills add WAROL52/data-viewercn --skill data-viewercn
```

Il est dans [`skills/data-viewercn`](skills/data-viewercn) (`SKILL.md` et ses références, en anglais, lues à la demande).

## Développer

Node 22.18 ou plus, et pnpm.

```sh
pnpm install
pnpm run playground      # http://localhost:47231
pnpm run site            # le site de documentation, http://localhost:47235
node scripts/lighthouse.mjs mobile after=site/out   # après un site:build avec PAGES_BASE_PATH=/data-viewercn
pnpm run check           # types, biome, tests et couverture
pnpm run test:browser    # vrai navigateur, avec agent-browser (npm i -g agent-browser)
pnpm run test:install    # installe chaque item du registry dans un projet vide
pnpm run test:latest     # les dernières versions, dans une copie : docs/update-policy.md
```

Règles du dépôt : [`CLAUDE.md`](CLAUDE.md). Vocabulaire : [`GLOSSARY.md`](GLOSSARY.md). Décisions : [`docs/adr`](docs/adr) et [`docs/data-viewercn-design.md`](docs/data-viewercn-design.md).

## Licence

[MIT](LICENSE)
