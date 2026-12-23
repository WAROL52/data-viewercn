# CLAUDE.md

## Commandes

- Le gestionnaire de paquets est **pnpm**. N'utilisez pas npm (pas de `package-lock.json`).
- `pnpm install` : installer les dépendances (`--frozen-lockfile` en CI).
- `pnpm run check` : typecheck, biome, tests et couverture. À lancer avant tout commit.
- `pnpm run test:postgres` : les suites de `src/server` sur PostgreSQL (démarre son conteneur `data-viewercn-test-pg`, port 54329 ; `TEST_DATABASE_URL` désigne un autre serveur), avec 100 % de couverture (ADR 0014).
- `pnpm run test:browser` : parcours clavier, souris et contrastes dans un vrai navigateur (`agent-browser` installé ; construit le playground, voir `PLAYGROUND_PORT`).
- `pnpm run test:monorepo` : data-viewercn dans un paquet d'un monorepo (CLI shadcn, typecheck, `next build`, PostgreSQL, navigateur ; ADR 0015).
- `pnpm run test:latest` : les dépendances surveillées à leur dernière version, dans une copie (`docs/update-policy.md`).
- `pnpm run test:install` : installe chaque item de `registry.json` dans un projet vide avec le CLI shadcn, puis compile (accès réseau npm requis).

## Règles du dépôt

- Couverture à 100 % des lignes, branches et fonctions, sans exclusion (ADR 0001).
- Le cœur (`src/core/`) n'importe ni React, ni DOM, ni routeur, ni lib de validation (seule dépendance permise : `@ui-sdk/core`, ADR 0004). Les adaptateurs (React, schema providers) sont des fichiers séparés, chacun un item de registry (décisions Q1, Q4, Q11 de `docs/data-viewercn-design.md`).
- Vocabulaire : `GLOSSARY.md`. Décisions d'architecture : `docs/adr/`. Spécification de départ : `docs/data-viewercn-design.md` (26 décisions) et son prototype `docs/data-viewercn-visual.html`.
- Les messages d'erreur du paquet sont en anglais.
- Développement test-first (skill `tdd`) : un test qui échoue, puis le code minimal.
- Site (ADR 0012) : la logique du builder est pure (`site/builder`, `site/lib`), ses composants sont dans `site/ui`, les trois sous couverture ; `site/app` ne porte que les routes et leur contenu. Un réglage du paquet (variable CSS, hauteur) s'ajoute au registre `site/builder/registry`.
- Couches : `src/model` (pur), `src/core/<composant>` (primitives UI SDK), `src/react` (adaptateur `.tsx`), `src/server` (adaptateur Prisma, ADR 0011) ; Biome impose le sens des imports (ADR 0005). Ordre de livraison (Q14) : cœur → Table → Board → Chart → Roadmap → Dashboard.
- Tout fichier listé dans `registry.json` est copié dans le projet de l'utilisateur : pas d'import qui sort de `src/` hormis `@/components/ui/*` depuis `src/react` (ADR 0009), imports relatifs **sans** extension `.ts` ou `.tsx` (un projet Next n'active pas `allowImportingTsExtensions` ; ADR 0005). Après tout changement de fichier, relancer `pnpm run registry`.
- Le schéma des paramètres d'URL est versionné (`URL_SCHEMA_VERSION`) : ne jamais changer le sens d'une clé existante sans incrémenter la version.

## Tests

- Vitest (ADR 0006) : `pnpm run test` ; projet `model` en node, projet `ui` en jsdom (`src/test/setup.ts`), projet `server` sur une vraie base SQLite (`src/test/prisma-setup.ts`) ; `vitest.postgres.config.ts` rejoue ces suites sur PostgreSQL (`src/test/database.ts` porte la seule différence). Les composants React sont en `.tsx` et se testent avec Testing Library, `@testing-library/user-event` et le `Harness` de `src/react/harness.tsx`.
- Ne jamais comparer un élément DOM avec `assert.equal`/`toEqual` : un échec fait formater tout l'arbre jsdom et fige la machine. Utiliser `expect(element === null).toBe(true)`.
- Lancer un fichier à la fois avec des limites : `nice -n 19 timeout -s KILL 90 npx vitest run --project ui <fichier>`.
- Après une exécution avec `--coverage`, supprimer `coverage/` si on l'a produit à la main.
- Chaque nouvelle primitive passe une vérification par mutation : casser un comportement, voir un test échouer, restaurer.

## UI SDK

- Les contrôles de `src/react` sont des composants shadcn en base UI SDK : suivre le skill `shadcn` (`.claude/skills/shadcn/`) ; `components/ui/` est généré par `pnpm dlx shadcn@latest add` et ne se modifie pas à la main.

- Avant d'écrire une primitive ou un composant, suivre le skill `ui-sdk` et lire `node_modules/@ui-sdk/core/docs/` (chercher `core.md` par titre).
- Tests de primitive : `@ui-sdk/core/testing`. Chaque interface a un test `createAgent`.
- Le port du playground est 47231 (`PLAYGROUND_PORT` pour le changer) : éviter 3000 et 3001.

## Documentation

- Tout changement de comportement met à jour `docs/data-viewercn-design.md` ou un ADR dans le même commit.
