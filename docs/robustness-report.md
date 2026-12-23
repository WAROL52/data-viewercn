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

## R2 — volume et plans d'exécution

**Fait** : `src/server/volume.postgres.test.ts`, 200 000 lignes déterministes ; section « Volumes et index » (conception, page Serveur, skill).

**Défauts trouvés et corrigés** :

- **Pagination** : avec un tri sur une colonne à vides, le curseur de Prisma 7.10.1 n'envoie pas de `LIMIT` : la page 2 rapatriait 49 401 lignes pour en montrer 50. Ces ordres paginent désormais par décalage (D9).
- Sommes et comptes par groupe lisaient toutes les lignes (135 et 220 requêtes à la sonde) : `aggregate` et `groupBy` (D10) ; les lectures restantes ne gardent plus les lignes.
- Après une comparaison en mémoire, comptes et pages relisaient toute la portée : jusqu'à 400 éléments trouvés sont redonnés à la base.
- Un joker à l'intérieur d'une valeur ne pré-filtrait rien.

**Changement de comportement** : `maxGroups` refuse aussi les tranches de plus de 200 valeurs (D11).

**Vérifications** : `pnpm run test:postgres` (412 tests, 100 %), projet `server` SQLite (277 tests, 100 % de `src/server`), `pnpm run check` avant le commit.

**Limites** : la pagination par décalage parcourt l'index jusqu'à la page, et une insertion avant la page peut répéter un élément ; un filtre en mémoire sur un motif sans partie fixe lit toute la portée ; graphique, roadmap et ordre mixte gardent une ligne par résultat ; le compte total lit toute la portée ; la mémoire n'est bornée par un test que largement (300 Mo).

## R3 — sécurité et fuzz

**Fait** : `src/test/fuzz.ts` (générateur à graine), `src/model/fuzz.test.ts` (liens partagés), `src/server/fuzz.test.ts` (requêtes quelconques, deux locataires, différentiel avec le navigateur ; deux bases), `src/server/security.test.ts` (colonnes non exposées, portée contournée, motifs longs, limites).

**Défauts trouvés et corrigés** (chacun vu en échec d'abord) :

- navigateur : un lien `?q=urgent:__proto__` faisait tomber la page ; `has:constructor` gardait tout ; limite d'une colonne nommée comme une propriété d'objet ;
- serveur : `estimate:>x` gardait toutes les valeurs ; une plage ou `a*b` sur une liste était satisfait par deux valeurs différentes ; `log*gin` trouvait « login » ; `assignee:**` gardait les non-assignés ; `count` avec un champ comptait les valeurs (régression de R2) ; 100 termes en mémoire dépassaient les 64 jointures de SQLite (500) ;
- les deux : bornes de date invalides comparées comme du texte par le navigateur ; texte libre trouvant le séparateur d'une liste.

**Vérifications** : mutation (portée retirée du filtre : 9 tests rouges, puis restaurée) ; fuzz à plus de graines que la CI (SQLite : 5 graines × 800, Postgres : 4 × 500) sans échec.

**Limites** : le différentiel porte sur 40 lignes et un schéma ; l'écart documenté du texte libre après un signe rare (`_`, `+`, `#`…) n'est pas levé ; une ligne supprimée entre deux lectures raccourcit la page.

## R4 — hôtes Hono et oRPC

**Fait** : `source.query(request, context, { signal })` ; `src/server/hosts.test.ts` (Hono 4.13.26, Hono 5.0.3, oRPC 1.17.4 avec son client : vue du lecteur, pagination, corps invalide → 400, non authentifié sans aucune lecture, requête abandonnée) sur les deux bases ; exemples typés `site/examples/server-hono.ts` et `server-orpc.ts`, page « Serveur », référence du skill, conception.

**Décisions** : D15 (signal), D16 (versions d'hôtes). Hono 5 est paru le mois de ces travaux : les deux majeures sont testées, dans des versions qui respectent l'âge minimal de publication de pnpm (aucune exception).

**Limites** : l'annulation ne coupe pas la requête SQL partie (Prisma ne le permet pas) ; aucun serveur n'écoute un port dans ces tests (`app.request`, `handler.handle`) : le trajet réseau est couvert par le scénario R5.

## R5 — monorepo isolé

**Fait** : `scripts/install/monorepo.mjs` et sa fixture (`apps/web` Next 16 + shadcn Base UI, `packages/ui`, `packages/data-views` + shadcn UI SDK + data-viewercn, `apps/server` Hono + Prisma PostgreSQL) ; 13 vérifications navigateur (lignes venues de Postgres par locataire, pagination, filtre, tri, édition refusée puis acceptée, cloisonnement des deux locataires, menus des deux bibliothèques, styles des deux paquets, popups de la vue dans un dialogue Base UI, Échap, saisie dans le panneau) ; job CI « Monorepo » (écrit, non poussé) ; réponse « Paquet isolé » du builder, page « Installer », skill, ADR 0015.

**Défauts trouvés et corrigés** :

- le registre déclarait tout en `registry:file` : dans un paquet avec ses alias, la CLI ne réécrivait rien et la vue aurait importé les composants de l'application ;
- un Échap fermait à la fois le popup de la vue et le dialogue Base UI de l'application (Base UI demande deux fois pour la même touche) : `keepsEscape`.

**Commandes et résultats** : `pnpm run test:monorepo` → 13/13, « Monorepo test passed » ; `pnpm run test:install` → 250 vérifications, réussi ; `pnpm run test:browser` → 16/16 (le pilotage a été factorisé) ; `pnpm run check` → 1380 tests, 100 % ; `pnpm run test:postgres` → 484, 100 %.

**Signalé (interop, pas de correctif chez eux)** : Base UI 1.10 ne regarde pas `defaultPrevented` ; UI SDK ne l'arrête pas avant lui.

**Limites** : Radix n'a pas été éprouvé (le skill dit quoi faire, sans preuve) ; la fixture écrit ses composants à la main, pas avec le code que le builder génère (un test compare les fichiers de configuration, et vérifie les imports du code généré) ; dans le paquet, `package.json` de départ déclare ce que `shadcn init` installerait pour Base UI.

## R6 — cas limites de l'interface et accessibilité

**Fait** : `src/react/server-errors.test.tsx` (erreur puis « Retry » pour table, board, roadmap, chart, blocs stat/table/board/chart et chiffres du dashboard ; requête abandonnée) ; `src/react/hostile-data.test.tsx` (nulls, texte de 5 000 caractères, emoji, droite à gauche, balisage et `javascript:` affichés comme texte, valeurs hors type, ids en double, 5 000 lignes, liste vide) ; test navigateur : axe sur tous les layouts, un item, les menus, les suggestions et les données hostiles, débordement en LTR et RTL à 1280 et 360 px, noms longs lus depuis leur début.

**Défauts trouvés et corrigés** :

- axe : des boutons dans la liste d'onglets, un bouton dans une carte `option`, l'en-tête de la colonne d'actions sans texte, `article` avec `role="group"` ;
- un bloc « stat » dont le serveur échouait affichait `0` ; l'échec des chiffres d'un dashboard était muet ;
- un `id` donné deux fois affichait deux lignes, et l'édition visait l'une d'elles ;
- le nom long d'un couloir du board sortait de sa bande ; en RTL, une valeur latine coupée perdait son début ;
- `groupItems` recopiait le groupe à chaque item (quadratique).

**Commandes et résultats** : `pnpm run check` → 1407 tests, 100 % (lignes 5814/5814, branches 5136/5136) ; `pnpm run test:browser` → 25/25 ; `pnpm run test:install` → réussi ; `pnpm run test:monorepo` → réussi ; vérification par mutation sur `uniqueItems` (3 tests rouges, puis restauré) ; captures regardées (onglets, board et table en RTL).

**Décisions** : D20 à D24.

**Limites** : axe n'attrape qu'une partie des défauts d'accessibilité, et aucun essai n'a été fait avec un lecteur d'écran ; les bulles des graphiques et le glisser en RTL ne sont pas éprouvés ; les tests jsdom ne voient pas la mise en page. **Changement visible** : le « … » d'un onglet n'est plus un arrêt de tabulation ; un bouton apparaît après les onglets quand il a le focus.


## R7 — dérive des dépendances

**Fait** : `pnpm run test:latest` (`scripts/latest/`, partie pure testée), workflow hebdomadaire `.github/workflows/latest.yml` (écrit, non poussé), `docs/update-policy.md`.

**Trouvé** : le tag `latest` de `prisma` désigne 8.0.0-rc.46, sans `prisma generate` ; `check`, `test:postgres` et `test:monorepo` tombent avec. La CLI suit désormais `@prisma/client` (D28). Qui installe `prisma` sans version a ce problème : le skill et le builder disent `prisma@7`.

**Commandes et résultats** : `pnpm run test:latest` → `install`, `check`, `test:postgres`, `test:monorepo` réussis (le premier essai, avec Prisma 8, avait les trois échecs attendus) ; `pnpm run check` vert.

**Décisions** : D25 à D28.

**Limites** : aujourd'hui les versions épinglées sont presque toutes les dernières, le job n'a donc encore vu qu'une vraie dérive (Prisma) ; le workflow n'a jamais tourné chez GitHub ; `test:browser` et `test:install` n'y sont pas rejoués.

## R8 — matrice de préparation

État mesuré le 2026-12-23 sur cette branche. **Aucun job CI n'a encore tourné chez GitHub** (rien n'est poussé) : « job » désigne ce qui est écrit dans `.github/workflows/`, les résultats sont ceux de cette machine.

| # | Obstacle | Preuves (fichiers) | Job CI | Résultat local | État |
|---|---|---|---|---|---|
| B1 | Adaptateur éprouvé sur SQLite seulement | suites de `src/server/` rejouées par `vitest.postgres.config.ts`, `src/test/database.ts` | PostgreSQL | `test:postgres` : 484 tests, `src/server` à 100 % | Levé (PostgreSQL 18) |
| B2 | Comportements propres à Postgres | `src/server/types.postgres.test.ts` | PostgreSQL | dans les 484 | Levé, avec limites (listes natives, `Json`, `Citext`, fuseau de session) |
| B3 | Gros volumes | `src/server/volume.postgres.test.ts` (200 000 lignes, `EXPLAIN`, lignes rapatriées, budget de 10 s par requête, mémoire) | PostgreSQL | dans les 484 | Levé pour les premières pages indexées ; limites en R2 |
| B4 | Cloisonnement et abus | `src/server/security.test.ts`, `src/server/fuzz.test.ts`, `src/model/fuzz.test.ts` | Types…coverage, PostgreSQL | verts sur les deux bases | Levé, dans la portée du fuzz (R3) |
| B5 | Hono + oRPC | `src/server/hosts.test.ts`, `site/examples/server-hono.ts`, `server-orpc.ts` | Types…coverage, PostgreSQL | verts | Levé (sans port ouvert ; le trajet réseau est couvert par B6) |
| B6 | Base UI et UI SDK dans un monorepo | `scripts/install/monorepo.mjs`, `scripts/install/monorepo/`, `monorepo-browser.mjs` | Monorepo | 13/13 | Levé sur la fixture |
| B7 | Tailwind 4 et CSS d'un paquet voisin | mêmes fichiers (styles vérifiés dans le navigateur), `site/builder/generate/` | Monorepo, Types…coverage | verts | Levé |
| B8 | Versions | `scripts/latest/`, `docs/update-policy.md` | Latest versions (hebdomadaire, non bloquant) | `test:latest` vert | Levé côté mécanisme ; l'alerte est l'échec du job |
| B9 | Cas limites et accessibilité | `src/react/server-errors.test.tsx`, `hostile-data.test.tsx`, `scripts/browser-test.mjs`, `browser-axe.mjs`, `playground/app/edge` | Types…coverage, Real browser | 25/25 au navigateur | Levé pour ce qu'axe et ces parcours voient |

**Ajouté en R8** : le test d'un gros dashboard (30 blocs sur 5 000 items, tables rendues par parties), prévu au plan et manquant en R6.

**Commandes, état final** : `pnpm run check` → 1413 tests, 100 % (lignes 5814/5814, branches 5136/5136) ; `test:postgres` → 484 ; `test:browser` → 25/25 ; `test:install` → 250 vérifications ; `test:monorepo` → 13/13 ; `test:latest` (joué en R7) → réussi.

### Limites qui restent

- CI jamais exécutée chez GitHub ; un premier passage peut révéler des écarts (durées, Chrome, réseau).
- PostgreSQL 18 seulement ; texte ordonné par la collation de la base.
- `@prisma/adapter-pg` 7.10.1 décale les `timestamptz` si la session n'est pas en UTC (non signalé à Prisma).
- Un entier lu par une relation et déclaré `z.number()` peut encore donner une 500 sur un filtre hors bornes.
- Base UI 1.10 ignore `defaultPrevented` (contourné par `keepsEscape`) ; Radix jamais éprouvé.
- Aucun essai avec un lecteur d'écran ; bulles des graphiques et glisser en RTL non éprouvés.

### Au moment d'installer dans le projet réel

1. Faire passer la CI de cette branche (push et PR, à ta décision).
2. Suivre le schéma « paquet isolé » : réponse du builder, page « Installer », ADR 0015. Installer `prisma@7`, jamais `prisma` sans version.
3. Ouvrir la connexion PostgreSQL en UTC ; vérifier la version (éprouvé : 18).
4. Écrire les `scope` réels et les tester avec deux locataires ; nommer les enums lus par relation (`enums`) ; borner les entiers lus par relation.
5. Créer les index recommandés (section « Volumes et index ») et regarder les plans sur les vraies données.
6. Si l'application ouvre des popups de la vue dans ses dialogues Base UI : brancher `keepsEscape`.
7. Vérifier le thème (variables `--chart-*`, contrastes) et passer axe sur les vraies pages.
8. Passer `test:latest` avant, pour savoir ce qui a bougé depuis.
