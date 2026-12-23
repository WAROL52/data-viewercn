# Plan : rendre data-viewercn robuste, preuves à l'appui

> Statut : plan de départ (2026-12-23). But de l'utilisateur : pouvoir installer data-viewercn plus tard dans un gros projet réel (monorepo pnpm, Next 16, React 19, Tailwind 4, zod 4, Prisma 7 sur **PostgreSQL**, couche serveur **Hono + oRPC**, shadcn sur **Base UI**), **sans y toucher maintenant**. Chaque obstacle identifié doit être levé **par des tests automatiques qui tournent en CI**, pas par des affirmations. Rien de ce projet réel n'entre dans ce dépôt (public) : ni noms, ni schémas, ni données ; les cas de test sont génériques.

## 1. Les obstacles à lever, et la preuve attendue

| # | Obstacle | Preuve attendue (tests, en CI) |
|---|---|---|
| B1 | L'adaptateur Prisma n'a été éprouvé que sur SQLite | Les **mêmes suites** de tests passent sur **PostgreSQL** (version récente, 17 ou 18) via un projet Vitest dédié et un job CI avec service Postgres |
| B2 | Comportements propres à Postgres (casse, accents, enums natifs, Decimal/BigInt, DateTime et fuseaux, tri des NULL, listes, JSON) | Tests ciblés par type de colonne et par opérateur, comparés au comportement SQLite documenté |
| B3 | Gros volumes (centaines de milliers de lignes) | Jeu de 200 000 lignes : budgets de temps larges mais réels, **plans d'exécution** (`EXPLAIN`) vérifiés (pas de balayage inutile avec index recommandés), mémoire bornée, pagination stable |
| B4 | Isolation entre locataires (`scope`) et abus de requêtes | Tests de sécurité à deux locataires sur les deux bases ; tests de **fuzz** du filtre et de la requête (jamais d'exception autre que `RequestError`, temps borné, `scope` jamais contourné) |
| B5 | La couche serveur du projet cible est Hono + oRPC, pas des routes Next | Tests qui montent `source.query` derrière une application **Hono** (et un routeur **oRPC** si l'installation est raisonnable) avec requêtes réelles sur Postgres |
| B6 | shadcn du projet cible est sur **Base UI**, data-viewercn exige **UI SDK** | Scénario d'installation **monorepo isolé** : `apps/web` et `packages/ui` sur shadcn Base UI, `packages/data-views` (shadcn UI SDK, son propre `components.json`) avec data-viewercn ; `apps/web` l'importe ; **typecheck, `next build` et un test navigateur passent** ; les deux jeux de composants cohabitent |
| B7 | Tailwind 4 doit voir les classes d'un paquet voisin, CSS importé du bon endroit | Dans ce même scénario, une vérification navigateur que les styles s'appliquent (contrastes, tailles), et le guide du builder produit ces étapes |
| B8 | Versions : UI SDK en bêta épinglée, zod 4, Prisma 7 | Un workflow **planifié** qui teste contre les dernières versions de ces dépendances (non bloquant, avec alerte) ; politique de mise à jour écrite |
| B9 | Cas limites de l'interface (erreurs réseau, 500, requêtes annulées, vide, très gros textes, emoji, RTL, valeurs nulles, identifiants en double) | Tests de composants et du vrai navigateur pour chacun ; audit d'accessibilité automatique (axe) en CI sur chaque layout |

## 2. Principes

- **Les mêmes tests, deux bases.** Les suites de l'adaptateur sont paramétrées par fournisseur ; on ne copie pas les tests. Le code propre à un fournisseur est isolé et nommé (pas de `if postgres` éparpillés).
- **Couverture 100 %** (ADR 0001) sans exclusion : décider (et consigner dans un ADR) comment elle est mesurée avec deux bases (par exemple : le job SQLite et le job Postgres exigent chacun 100 % de `src/server` ; ou la fusion des deux rapports).
- **Reproductible en local et en CI.** Une commande locale (`pnpm run test:postgres`) démarre **son propre** conteneur Docker (`data-viewercn-test-pg`, port 54329 par défaut, surchargeable par `TEST_DATABASE_URL`), attend sa disponibilité, lance les tests, et le supprime. En CI : service Postgres du job.
- **Pas de test fragile.** Les budgets de temps sont larges et stables ; on teste surtout des **propriétés** (plan d'exécution, nombre de requêtes, bornes) plutôt que des millisecondes.
- **Chaque correction de bug** vient avec un test qui échouait avant. Mutation rapide (casser, voir échouer, restaurer) pour toute nouvelle logique.
- Aucune nouvelle dépendance d'exécution dans les items du registre sans raison documentée ; les dépendances de test sont des devDependencies.
- Docs à jour dans le même commit : `docs/prisma-adapter-design.md` (PostgreSQL passe de « non testé » à ses limites réelles), `docs/data-viewercn-design.md`, ADR, page Serveur du site, skill `skills/data-viewercn`, README.

## 3. Tranches

### R0 : socle PostgreSQL
Schéma Prisma de test pour Postgres (modèle générique : `Issue`, `User`, `Label`, enum natif, Decimal, BigInt, DateTime, JSON), client généré à part, projet Vitest `postgres`, script `test:postgres` (conteneur propre, port 54329, nettoyage), service dans `.github/workflows/ci.yml` (job « PostgreSQL »), ADR sur la mesure de couverture. Les suites existantes de `src/server` tournent sur les deux bases.

### R1 : exactitude sur Postgres
Faire passer toutes les suites, corriger l'adaptateur où le comportement diffère (insensibilité à la casse, accents, `%`/`_`, enums natifs, tri des NULL, types numériques, dates, agrégations de graphiques par jour/semaine/mois/trimestre/année sur Postgres, regroupements, board par colonne, roadmap). Utiliser les capacités natives de Postgres quand elles évitent les lectures de lignes propres à SQLite, en gardant le comportement identique côté API.

### R2 : volume et plans d'exécution
Jeu de 200 000 lignes (généré, déterministe), index recommandés documentés, tests de plan (`EXPLAIN`), pagination stable (égalités de tri), comptes et regroupements bornés, mesure de mémoire, page de doc « Index et volumes ».

### R3 : sécurité et fuzz
Contournements de `scope`, clés `__proto__`/`constructor`, traversées de relations hors schéma, limites (100 conditions, 200 valeurs), profondeur, chaînes énormes, motifs `LIKE` pathologiques. Fuzz (générateur pseudo-aléatoire à graine fixe, graine affichée en cas d'échec) du parseur de filtre, de la validation de requête et des traductions `where`/`orderBy`, sur les deux bases. Isolation à deux locataires sur chaque type de lecture (liste, comptes, graphiques, colonnes de board, blocs de dashboard).

### R4 : hôtes serveur
Tests derrière **Hono** (`app.request`) puis **oRPC** si faisable : erreurs mappées (`RequestError` → 400), authentification fournie par le contexte, annulation de requête, corps invalide. Exemples de code dans la doc et le skill.

### R5 : monorepo isolé (le grand test d'intégration)
Nouveau scénario de `scripts/check-install.mjs` (et job CI) : espace de travail pnpm généré dans un dossier temporaire, avec `apps/web` (Next, shadcn Base UI), `packages/ui` (Base UI), `packages/data-views` (shadcn UI SDK + data-viewercn), `apps/server` (Hono + Prisma Postgres + adaptateur). Étapes vérifiées : installation par la CLI shadcn dans le paquet, import du CSS, Tailwind 4 qui scanne le paquet, typecheck de tout l'espace, `next build`, démarrage du serveur et du web, **test navigateur** (lignes chargées depuis Postgres, filtre, tri, pagination, édition refusée et acceptée, deux locataires), cohabitation Base UI / UI SDK (aucun conflit de contextes, de portails, de styles). Le guide du builder et la page « Installer » documentent ce schéma « paquet isolé » ; le builder propose l'option « monorepo / paquet isolé ».

### R6 : interface, cas limites et accessibilité
Erreurs réseau et 500 (états d'erreur et « Réessayer »), requêtes annulées, listes vides, valeurs nulles partout, textes très longs, emoji, texte de droite à gauche, identifiants en double (comportement défini et testé), gros dashboards. Audit axe automatique de chaque layout dans le job navigateur. Corriger ce qui sort.

### R7 : dérive des dépendances
Workflow planifié (hebdomadaire) qui installe les dernières versions de UI SDK, zod, Prisma, ECharts, React/Next dans un clone et lance `check` + le scénario monorepo ; ouvre une issue **de suivi interne seulement si l'utilisateur l'a autorisé** (sinon se contente d'échouer et de l'écrire dans le résumé du job). Document « politique de mise à jour ».

### R8 : bilan
`docs/robustness-report.md` : une **matrice de préparation** qui relie chaque obstacle B1 à B9 à ses tests (fichiers, jobs CI), avec les commandes lancées et leurs résultats, les limites restantes (honnêtement), et la liste de ce qu'il restera à faire au moment d'installer dans le projet réel.

## 4. Méthode de l'agent

- Branche `feat/postgres-robustness` créée depuis `develop`. **Un commit local par tranche**, une fois `pnpm run check` vert (message terminé par « Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com> »). Jamais `HANDOFF.md` (`git add -A -- . ':!HANDOFF.md'`).
- **Interdit sans accord explicite de l'utilisateur, via l'agent principal** : push, PR, merge, issue, publication, déclenchement de workflows distants.
- **Docker** : ne créer, démarrer, arrêter ou supprimer que des conteneurs/volumes/réseaux dont le nom commence par `data-viewercn-`. Ne jamais toucher aux conteneurs `hivelab-*` ni aux ports 55433, 12525, 18025. Ne pas lire ni modifier `/home/warol52/DEV/HIVELAB`.
- Ports : 47231 (playground), 47234 (test navigateur), 47235 (site), 54329 (Postgres de test). Pas 3000/3001. N'arrêter que ses propres processus.
- Avant chaque tranche : relire ce plan, CLAUDE.md, ADR 0001, 0005, 0011, `docs/prisma-adapter-design.md`. Test d'abord. Pas de réduction du seuil de couverture, pas d'exclusion.
- Rendre compte dans `docs/robustness-report.md` (une section par tranche : fait, commandes de vérification et résultats, décisions, reste) ; terminer chaque tour de fin de tranche par « TRANCHE Rn TERMINÉE » et enchaîner ; « BLOQUÉ : <question> » si une décision engage l'utilisateur ; « ROBUSTESSE TERMINÉE » à la fin.
- Décisions structurantes non prévues : les écrire dans le journal ci-dessous **avant** de coder.

## 5. Critères de réussite

- Job CI « PostgreSQL » vert : mêmes suites que SQLite, couverture 100 % de `src/server`.
- Jeu de 200 000 lignes : plans d'exécution sans balayage évitable, réponses sous budget, pagination stable.
- Fuzz et tests de sécurité verts sur les deux bases ; aucun contournement de `scope`.
- Tests Hono (et oRPC) verts sur Postgres.
- Scénario monorepo isolé vert en CI (typecheck, build, navigateur) avec Base UI et UI SDK cohabitant.
- Audit d'accessibilité automatique vert sur les cinq layouts.
- `robustness-report.md` avec la matrice B1 à B9 entièrement renseignée.

## 6. Journal des décisions

### R0 (2026-12-23)

- **D1. Deux configurations Vitest, une seule suite.** `vitest.postgres.config.ts` (projet `postgres`) rejoue `src/server/**/*.test.ts` ; `vitest.config.ts` reste sur SQLite et `pnpm run check` ne demande jamais Docker. La différence entre bases tient dans un module de test (`src/test/database.ts` : client et options de source).
- **D2. Couverture (ADR 0014).** Chaque exécution exige seule 100 % de `src/server` ; pas de fusion de rapports.
- **D3. Schéma de test Postgres** dans `playground/prisma/postgres/` (client généré à part), mêmes noms de modèles et de champs que le schéma SQLite, avec les types natifs de Postgres (enums, `Decimal`, `BigInt`, `Json`).
- **D4. Jamais de remise à zéro d'une base existante.** Chaque exécution crée sa propre base `data_viewercn_test_<aléatoire>` sur le serveur désigné, puis la supprime : un `TEST_DATABASE_URL` mal choisi ne détruit rien.

### R1 (2026-12-23)

- **D5. Tests propres à Postgres** dans `src/server/*.postgres.test.ts`, exclus du projet SQLite ; le moteur du navigateur reste la référence.
- **D6. Ce que la base ne sait pas lire ne lui est pas demandé** : joker ou `\` dans une valeur exacte (comparée en mémoire), nombre non entier ou hors bornes sur une colonne entière (arrondi vers la borne équivalente), année 0, uuid mal formé ; un octet NUL dans la requête est refusé (`RequestError`).
- **D7. Types reconnus** : `model.fields` (enum, `Int`, `BigInt`, `Json`) pour les colonnes du modèle ; `z.uuid()` / `z.guid()` pour un uuid ; `z.int32()` pour un entier lu par une relation. Un champ uuid n'entre pas dans la recherche libre. `Json` et les listes natives (`String[]`) sont refusés à la création, avec un message : utiliser une colonne ou une relation.
- **D8. Fuseaux** : `@prisma/adapter-pg` 7.10.1 lit et écrit mal les `timestamptz` quand la session n'est pas en UTC. L'adaptateur ne peut pas le corriger : la doc impose `TimeZone=UTC` sur la connexion, un test le prouve dans les deux sens. À signaler à Prisma (pas d'issue sans accord).

### R2 (2026-12-23)

- **D9. Le curseur de Prisma seulement quand aucune colonne triée n'accepte les vides** (ni ne passe par une relation) : sinon Prisma 7.10.1 n'envoie pas de `LIMIT` et rapatrie tout le reste. Les autres ordres paginent par décalage, corrigé d'un rang quand l'élément repère a quitté le filtre.
- **D10. La base fait les chiffres quand elle le peut** : `aggregate` pour les sommes, moyennes, minima et maxima d'une colonne du modèle, `groupBy` pour compter ses valeurs ; sinon les lignes sont lues par paquets et oubliées au fur et à mesure.
- **D11. `maxGroups` vaut aussi pour les tranches** (slice) : une réponse ne porte jamais un nombre de valeurs sans borne.
- **D12. Les tests de volume prouvent des propriétés** (plan `EXPLAIN` sans tri ni balayage, lignes rapatriées bornées, pagination complète), avec des budgets de temps larges.

### R3 (2026-12-23)

- **D13. Fuzz à graine fixe** (`src/test/fuzz.ts`) : `FUZZ_SEED` et `FUZZ_RUNS` la changent ; un échec imprime la graine, le numéro du cas et l'entrée. Trois propriétés : aucune erreur autre que `RequestError` sur une requête quelconque ; même réponse que le navigateur sur un filtre et un tri quelconques ; la réponse d'un locataire est la même que les données de l'autre existent ou non.
- **D14. Un nom de champ n'est que ce que les champs déclarent** (`Object.hasOwn`), dans le modèle comme sur le serveur.

### R4 (2026-12-23)

- **D15. `source.query(request, context, { signal })`** : une requête abandonnée par le client ne lit plus rien de la base après la requête en cours (les lectures longues se font par paquets). Prisma ne sait pas annuler la requête SQL déjà partie.
- **D16. Hôtes éprouvés** : Hono 4 (la version en place dans la plupart des projets) et Hono 5 (la dernière) par les mêmes tests, et un routeur oRPC 1.x, avec un vrai aller-retour (client, `Request`, `Response`) sur les deux bases.

### R5 (2026-12-23)

- **D17.** Le scénario est un script à part (`scripts/install/monorepo.mjs`, `pnpm run test:monorepo`), sa fixture des fichiers réels dans `scripts/install/monorepo/` ; le conteneur Postgres et le pilotage du navigateur sont partagés avec les scripts existants.
- **D18.** Un fichier du registre qui importe `@/…` est un `registry:component` (ADR 0015).
- **D19.** La cohabitation avec un dialogue Base UI se règle dans l'application, avec `keepsEscape` fourni par data-viewercn (ADR 0015) ; UI SDK n'est pas touché.

### R6 (2026-12-23)

- **D20.** Un item par `id` : la dernière valeur, à la première place (`uniqueItems`), dans le moteur et dans le viewer. Ni erreur ni avertissement : les pages d'un serveur le font déjà.
- **D21.** Une erreur passe avant un nombre : un « stat » en échec n'affiche rien d'autre ; l'échec des chiffres d'un dashboard est dit au-dessus des blocs.
- **D22.** Axe tourne dans le test navigateur existant (`axe-core` épinglé), règles WCAG 2.1 A/AA et bonnes pratiques ; les deux règles écartées le sont avec leur raison dans `scripts/browser-axe.mjs`.
- **D23.** Les « … » des onglets et des cartes restent pour le pointeur ; le clavier et les lecteurs d'écran ont un bouton après les onglets et Maj+F10.
- **D24.** Les données hostiles ont leur page dans le playground (`/edge`) : la mise en page ne se vérifie qu'en vrai navigateur.

*Écart à la méthode : ces décisions ont été consignées après le code de la tranche, pas avant.*

### R7 (2026-12-23)

- **D25.** Un seul script, `pnpm run test:latest` : une copie des fichiers suivis, les dépendances surveillées remises à `latest`, puis `check`, `test:postgres` et `test:monorepo`, chacun joué même si un autre échoue. Le dépôt n'est jamais modifié. Le workflow hebdomadaire ne fait que l'appeler.
- **D26.** Surveillé : UI SDK, zod, Prisma, ECharts, React, Next (le plan), et aussi Tailwind, Base UI, TanStack Query, la CLI shadcn, oRPC et Hono 5, qui sont sur le même chemin. Hono 4 reste épinglé : c'est la preuve de la majeure en place.
- **D27.** Aucune issue ni PR (non autorisé) : le job échoue et écrit dans son résumé les versions résolues et l'étape en échec. L'âge minimal de publication de pnpm reste en vigueur.
- **D28.** La CLI `prisma` suit la version `latest` de `@prisma/client` : son propre tag `latest` désigne une préversion 8, sans `prisma generate`, qui rendrait le job rouge sans rien apprendre. Le résumé donne la version que porte ce tag.
