# Robustesse : compte rendu

Branche `feat/postgres-robustness`, depuis `develop`. Feuille de route : `robustness-plan.md`.

## R0 — socle PostgreSQL

**Fait**

- Schéma de test Postgres (`playground/prisma/postgres/`) : enums natifs, `Decimal`, `Timestamptz` ; client généré à part.
- `vitest.postgres.config.ts`, `pnpm run test:postgres` (`scripts/test-postgres.mjs` : conteneur `data-viewercn-test-pg` sur 54329, en `tmpfs`, supprimé ensuite ; `TEST_DATABASE_URL` sinon), job CI « PostgreSQL » (écrit, non poussé, donc **jamais exécuté sur GitHub**).
- ADR 0014 (mesure de la couverture).
- Deux bugs réels de l'adaptateur sur PostgreSQL, vus par les suites existantes (45 tests rouges au premier passage) :
  1. un enum natif était comparé à `""` : la base refusait la requête (groupes, `no:`, slices vides) ; une valeur inconnue venue du navigateur aussi. Les enums du modèle sont reconnus (`model.fields`), ceux d'une relation se nomment (`enums`) ;
  2. un filtre à joker (`lo*n`) perdait des lignes : la pré-sélection `LIKE` oubliait `mode: "insensitive"`.

**Vérifications**

- `pnpm run check` : vert, 1236 tests, 100 % (4950/4950 branches).
- `pnpm run test:postgres` : vert, 252 tests, `src/server` à 100 % (481/481 branches).

**Décisions** : D1 à D4 du plan. L'ordre du texte suit la collation de la base ; la base de test est en `C.UTF-8` (même ordre que le navigateur). La collation linguistique est traitée en R1.

**Limites** : PostgreSQL 18 seulement (17 ou plus exigé par le banc). Les colonnes `BigInt`, `Json` et les listes natives viennent en R1.
