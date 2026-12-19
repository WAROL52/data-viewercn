# CLAUDE.md

## Commandes

- Le gestionnaire de paquets est **pnpm**. N'utilisez pas npm (pas de `package-lock.json`).
- `pnpm install` : installer les dépendances (`--frozen-lockfile` en CI).
- `pnpm run check` : typecheck, biome, tests et couverture. À lancer avant tout commit.
- `pnpm run test:install` : installe chaque item de `registry.json` dans un projet vide avec le CLI shadcn, puis compile (accès réseau npm requis).

## Règles du dépôt

- Couverture à 100 % des lignes, branches et fonctions, sans exclusion (ADR 0001).
- Le cœur (`src/core/`) n'importe ni React, ni DOM, ni routeur, ni lib de validation (seule dépendance permise : `@ui-sdk/core`, ADR 0004). Les adaptateurs (React, schema providers) sont des fichiers séparés, chacun un item de registry (décisions Q1, Q4, Q11 de `docs/data-viewercn-design.md`).
- Vocabulaire : `GLOSSARY.md`. Décisions d'architecture : `docs/adr/`. Spécification de départ : `docs/data-viewercn-design.md` (26 décisions) et son prototype `docs/data-viewercn-visual.html`.
- Les messages d'erreur du paquet sont en anglais.
- Développement test-first (skill `tdd`) : un test qui échoue, puis le code minimal.
- Ordre de livraison (Q14) : cœur → Table → Board → Chart → Roadmap → Dashboard.
- Tout fichier listé dans `registry.json` est copié dans le projet de l'utilisateur : pas d'import qui sort de `src/`, imports relatifs avec extension `.ts`.
- Le schéma des paramètres d'URL est versionné (`URL_SCHEMA_VERSION`) : ne jamais changer le sens d'une clé existante sans incrémenter la version.

## Tests

- Tests React : `src/react/*.test.ts` avec jsdom (`src/react/harness.test.ts`). Les composants sont des `.ts` écrits avec `createElement` (ADR 0002) pour que `node --test` les exécute sans transpileur.
- Ne jamais écrire `assert.equal(element, null)` ni comparer un élément DOM : un échec fait formater tout l'arbre jsdom et fige la machine. Utiliser `assert.ok(element === null)`.
- Lancer un fichier de test à la fois avec des limites : `nice -n 19 timeout -s KILL 40 node --max-old-space-size=1024 --test --test-force-exit <fichier>`.
- `pnpm run typecheck` vérifie le cœur sans DOM (`tsconfig.json`, `src/core/`) puis l'adaptateur React avec DOM (`tsconfig.react.json`).

## UI SDK

- Avant d'écrire une primitive ou un composant, suivre le skill `ui-sdk` et lire `node_modules/@ui-sdk/core/docs/` (chercher `core.md` par titre).
- Tests de primitive : `@ui-sdk/core/testing` avec `src/core/ui-env.test.ts` en premier import. Chaque interface a un test `createAgent`.
- Le port du playground est 47231 (`PLAYGROUND_PORT` pour le changer) : éviter 3000 et 3001.

## Documentation

- Tout changement de comportement met à jour `docs/data-viewercn-design.md` ou un ADR dans le même commit.
