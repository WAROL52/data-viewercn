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

## R1 — exactitude sur Postgres

**Fait** : `src/server/types.postgres.test.ts` (une colonne de chaque type, chaque opérateur, tri avec vides, slices, groupes, graphiques par jour à année, fuseaux, clés `BigInt`, requêtes que la base ne peut pas porter), avec le moteur du navigateur pour référence.

**Défauts trouvés et corrigés** (chacun vu en échec d'abord) :

- `_` et `\` lus comme jokers par `ILIKE` (`title:100_done` trouvait `100Xdone` ; `a\b` ne trouvait rien) ;
- erreurs 500 sur : nombre non entier ou hors bornes pour une colonne entière, octet NUL, année 0, uuid partiel ou mal formé, identifiant de curseur hors bornes ;
- enum lu par une relation : lignes sans relation comptées deux fois dans le tri et les groupes ;
- clé primaire `BigInt` : réponse non sérialisable en JSON.

**Changement de comportement** (les deux bases) : un curseur qui nomme `1.5` pour une clé entière est refusé (il passait).

**Trouvé en amont, non corrigeable ici** : `@prisma/adapter-pg` 7.10.1 décale les `timestamptz` hors session UTC (lecture et écriture). Documenté (connexion en UTC obligatoire), constaté par un test. À signaler à Prisma si l'utilisateur le veut.

**Vérifications** : `pnpm run test:postgres` vert (382 tests avant docs, 100 %) ; `pnpm run check` avant le commit.

**Limites** : listes natives et `Json` non exposables ; texte ordonné par la collation de la base ; `@db.Citext` non éprouvé ; recherche libre d'un uuid absente sur Postgres (elle reste possible quand un autre terme force la comparaison en mémoire) ; un entier lu par relation et déclaré `z.number()` peut encore faire refuser par la base un filtre hors bornes (500).
