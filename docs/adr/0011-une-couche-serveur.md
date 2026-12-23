# 0011. Une couche serveur, `src/server/`

Date : 2026-12-20. Statut : accepté.

## Contexte

L'adaptateur Prisma (`docs/prisma-adapter-design.md`) s'exécute sur le serveur de l'application. Il n'est ni du modèle pur (il lit une base et dépend de zod), ni une primitive, ni un composant.

## Décision

- Une couche `src/server/`, à côté de `src/core/` et `src/react/` : elle importe `src/model/` et zod, jamais React ni UI SDK (Biome l'impose).
- Prisma n'est pas importé : la source reçoit le modèle (`prisma.issue`) et s'appuie sur `findMany` et `count`.
- Ses tests tournent sur une vraie base SQLite, avec le moteur du navigateur comme référence : le même filtre et le même tri doivent donner les mêmes éléments. Un double de Prisma referait Prisma, mal.

## Conséquences

- `pnpm run test` et `pnpm run typecheck` génèrent le client Prisma du playground.
- Le curseur de Prisma n'est utilisé que pour les ordres qui ne passent pas par une relation, où il perd des lignes (constaté sur Prisma 7.10.1 et SQLite) ; le jeton opaque porte aussi un décalage pour les autres cas, et quand l'élément repère a quitté le filtre.
- `%` et `_` ne sont pas échappés par Prisma : les conditions qui en contiennent sont résolues en lisant les lignes, comme le navigateur les compare.
- Les mêmes suites tournent sur PostgreSQL (ADR 0014).
