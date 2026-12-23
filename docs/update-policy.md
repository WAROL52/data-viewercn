# Politique de mise à jour

data-viewercn est copié dans le projet de l'utilisateur et s'appuie sur des bibliothèques qui avancent sans lui. Cette page dit comment une nouvelle version est vue, puis adoptée.

## La voir

`pnpm run test:latest` copie le dépôt, remet les dépendances surveillées à leur version `latest`, puis joue `check`, `test:postgres` et `test:monorepo`. Le dépôt n'est pas modifié (`--keep` garde la copie). Le workflow « Latest versions » le lance chaque lundi ; il échoue et écrit dans son résumé les versions résolues. Il n'ouvre ni issue ni PR.

Surveillé : UI SDK, zod, Prisma, ECharts, React, Next, Tailwind, Base UI, TanStack Query, la CLI shadcn, oRPC, Hono 5 (`scripts/latest/versions.mjs`). Hono 4 reste épinglé.

Ce que le job ne voit pas : une préversion (il suit le tag `latest`), une version publiée depuis moins que l'âge minimal de pnpm, les navigateurs, Node, PostgreSQL (son image est nommée dans les workflows).

**Prisma** : le tag `latest` de la CLI `prisma` désigne une préversion 8, sans `prisma generate`. La CLI suit donc `@prisma/client`. Quand `@prisma/client` passera en 8, le job deviendra rouge : la version 8 est un chantier à part (`src/server` lit des clients Prisma 7).

**Workflows planifiés** : GitHub ne les lance que depuis la branche par défaut, et les suspend après 60 jours sans activité sur un dépôt public.

## L'adopter

1. Une version par commit, sur une branche : la mettre dans les `package.json` (et dans `scripts/install/monorepo/`), et pour ce que le registre déclare, dans `scripts/build-registry.mjs`, puis `pnpm run registry`.
2. `pnpm run check`, `test:postgres`, `test:browser`, `test:install`, `test:monorepo`.
3. Un comportement qui change se corrige avec un test qui échouait avant.
4. UI SDK est en bêta et épinglé à une version exacte : lire ses notes avant, et ne jamais contourner un de ses bugs sans le signaler.
5. Ce qui est déjà copié chez l'utilisateur ne change pas seul : `shadcn add` de nouveau, puis relire le diff.

Une majeure (Prisma 8, React 20, Tailwind 5) se décide par un ADR.
