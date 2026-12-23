# 0014. La couche serveur est éprouvée sur SQLite et sur PostgreSQL

Date : 2026-12-23. Statut : accepté.

## Contexte

L'adaptateur Prisma n'était éprouvé que sur SQLite. PostgreSQL diffère : enums natifs, casse, collation, types.

## Décision

- Les suites de `src/server/` sont écrites une fois et tournent deux fois : `vitest.config.ts` (SQLite, dans `pnpm run check`) et `vitest.postgres.config.ts` (`pnpm run test:postgres`, job CI « PostgreSQL »). Ce qui diffère est dit dans `src/test/database.ts`.
- **Couverture** : chaque exécution exige seule 100 % de `src/server`. Les rapports ne sont pas fusionnés : une branche propre à une base se teste sans base (modèle de remplacement), donc des deux côtés.
- Chaque exécution PostgreSQL crée sa base, en `C.UTF-8`, puis la supprime : rien d'existant n'est effacé.

## Conséquences

- `pnpm run check` ne demande pas Docker ; `pnpm run test:postgres` le demande, sauf si `TEST_DATABASE_URL` désigne un serveur (PostgreSQL 17 ou plus).
- Un changement de `src/server` se vérifie sur les deux avant d'être poussé.
