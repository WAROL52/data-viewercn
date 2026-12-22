# Adaptateur de requêtes Prisma

Un helper qui relie une vue data-viewercn à une base lue par Prisma : le développeur décrit en zod les données qui peuvent sortir, déclare qui voit quoi, et obtient le filtre, la recherche, le tri, la pagination et les chiffres d'ensemble côté serveur. Un exemple Prisma + SQLite sert à l'essayer. Diagramme : [prisma-adapter-visual.html](prisma-adapter-visual.html).

## Termes

- **Adaptateur Prisma** : le helper qui relie la requête d'une vue à une base lue par Prisma. Éviter : apter, driver.
- **Requête de vue** : ce que la vue demande au serveur (filtre `q`, tri, groupe, slice, agrégat, position de pagination) ; le type `ViewRequest`. Éviter : requatte, payload.
- **Champ exposé** : un champ que le client a le droit de voir, filtrer et trier. Éviter : colonne, qui désigne la base.
- **Résumé de l'ensemble** : les chiffres que le serveur calcule sur tous les résultats d'un filtre, pas seulement sur la page envoyée (total, comptes par groupe et par slice, sommes, séries des graphiques). Éviter : info, métadonnées.
- **Portée** : le filtre de droits, `scope(context)`, ajouté en ET à toutes les lectures.

## Pourquoi

« Je veux créer un helper d'adaptateur de requête pour l'ORM Prisma : je schématise en zod les données qui peuvent sortir, le helper crée une sorte de créateur de filtre et de recherche pour satisfaire le besoin de la requête ; cela faciliterait le travail des développeurs pour lier leur ORM et les requêtes. Je veux un exemple avec Prisma SQLite pour tester. » Puis : « je veux aussi que la pagination / le scroll infini soit géré par le serveur, et le serveur peut envoyer quelques informations sur l'ensemble des données pour aider le front à avoir le bon résultat d'affichage et de vraies informations. »

## Décisions structurantes

### Forme du helper : une source prête à l'emploi, construite sur un traducteur

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| Traducteur pur | mixed | good | good | good |
| **Source prête à l'emploi sur le traducteur** | **good** | **good** | **mixed** | **good** |
| Générateur de code | mixed | poor | poor | good |

Le traducteur (requête de vue → `where`, `orderBy`) est une fonction pure, exportée et utilisable seule. La source (`createPrismaSource`) ajoute l'exécution : page, total, résumé. Le traducteur seul a perdu parce que chaque route réécrirait la lecture, le plafond et le filtre de sécurité. Le générateur a perdu parce que le code généré diverge et que c'est un outil de plus à maintenir. Point faible de la décision : la source touche à l'exécution (d'où la portée obligatoire), et le typage d'un délégué Prisma générique est délicat.

### Description des champs : le schéma zod

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **Schéma zod des données renvoyées** | **good** | **good** | **good** | **good** |
| Schéma Prisma lu automatiquement | good | mixed | poor | good |
| `Fields` seuls, zod pour valider | mixed | good | good | good |

Seuls les champs du schéma sont exposés : il sert de liste d'autorisation. Un réglage fait la correspondance quand les noms diffèrent (`assignee` → `assignee.name`). zod ne porte ni couleurs d'options ni libellés traduits : ils se donnent à côté. Le schéma Prisma a perdu parce qu'un champ ajouté en base deviendrait visible ; les `Fields` seuls parce qu'il faudrait tout écrire deux fois.

Types Prisma (2026-12-22, test d'installation) : `DateTime` se déclare `z.date()` (sortie en `AAAA-MM-JJ`), ou `z.iso.date()` pour une date écrite en texte ; `Decimal` et `BigInt` se déclarent `z.number()` et sont lus comme des nombres (un montant au-delà de 2^53 perd en précision). Une ligne qui ne suit pas le schéma lève une erreur qui nomme le champ, et dit `z.date()` quand c'est une date lue comme du texte.

### Travail du serveur : une page et un résumé de l'ensemble

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| Tout renvoyer jusqu'à un plafond | mixed | good | mixed | mixed |
| Tout en base d'un coup | good | mixed | poor | good |
| Page par page, table seulement | poor | mixed | mixed | good |
| **Page + résumé, par étapes** | **good** | **good** | **mixed** | **good** |

Le contrat prévoit dès le départ la position de pagination, le total, les comptes et les agrégats ; les layouts les branchent l'un après l'autre. Le front affiche les chiffres du résumé au lieu de compter les lignes reçues. Le plafond (d'abord accepté, puis rouvert à la demande de l'utilisateur) a perdu parce qu'il n'offre pas de scroll infini. Point faible : tant qu'un layout n'est pas branché, il doit dire qu'il ne montre qu'une partie des résultats.

### Version visée : Prisma 7

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **Prisma 7, traducteur isolé** | **good** | **good** | **good** | - |
| Prisma 8 tout de suite | mixed | mixed | poor | - |
| Les deux | good | mixed | mixed | - |

API `findMany({ where, orderBy })`. La version doit être épinglée : `npm i prisma` installe aujourd'hui la 8. La 8 a perdu parce qu'elle est en release candidate, a une autre API et traite SQLite en accès anticipé. Point faible : un second traducteur sera à écrire ; la requête de vue ne changera pas.

### Droits d'accès : portée obligatoire

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **`scope(context)` obligatoire** | **mixed** | **good** | **good** | **good** |
| Portée facultative | good | good | poor | good |
| Rien, délégué déjà restreint | mixed | mixed | poor | good |

Le `where` rendu par `scope` est combiné en ET avec le filtre du client, sur la page, le total et tous les comptes. Tout montrer s'écrit : `scope: () => ({})`. Les autres options ont perdu parce qu'un oubli de droits ne se voit pas en test.

### Côté front : un hook au-dessus de TanStack Query

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| Hook sans dépendance | good | good | mixed | good |
| Rien de nouveau (prop `result`) | poor | mixed | mixed | good |
| **Hook au-dessus de TanStack Query** | **good** | **good** | **mixed** | **good** |

`load(requête)` appelle la route du développeur ; le hook rend ce que `DataViewer` attend, avec chargement, erreur, `loadMore` et de quoi rafraîchir. Choix de l'utilisateur, contre la recommandation d'un hook sans dépendance : cache et nouvelles tentatives sont fournis, au prix d'une dépendance à `@tanstack/react-query`, limitée à l'item du hook.

## Choix courants

- **Recherche libre** : au plus près du comportement client (début de mot dans les champs texte, sans casse) : début du texte, ou mot précédé d'une espace ou d'un signe courant. Les écarts sont documentés ; un projet peut remplacer la clause par la sienne (FTS5 par exemple).
- **Pagination** : jeton opaque (`next`), avec `id` comme dernier critère de tri. On ne saute pas à une page donnée. Le curseur de Prisma sert quand aucune colonne triée n'accepte les vides ni ne passe par une relation ; sinon le jeton porte un décalage (le curseur perd des lignes à travers une relation, et avec une colonne à vides Prisma 7.10.1 n'envoie pas de `LIMIT` : il rapatrie tout ce qui suit). Quand l'élément repère a quitté le filtre, le décalage recule d'un rang.
- **Ordre** : celui du navigateur. Les choix (`select`, booléens) suivent l'ordre de leurs options et les valeurs vides viennent en dernier, ce que la base ne sait pas faire : la source lit alors des segments l'un après l'autre (au plus 200). Quand des segments ne suffisent pas (un choix après une colonne ordinaire, un second tri sur une relation facultative, un texte laissé vide, une date avec heure suivie d'un autre tri, plus de 200 segments), la source lit les colonnes triées de tous les résultats et ordonne comme le navigateur. Seul écart : un tri sur une date avec heure placé en dernier suit l'heure à l'intérieur d'un jour.
- **Relations** : vers un seul (responsable, projet), filtre, recherche, tri et comptes ; vers plusieurs (étiquettes), filtre, recherche et affichage, sans tri (les capacités le désactivent).
- **Comptes et agrégats** : sans SQL brut. Un choix est compté option par option ; les valeurs d'une autre colonne du modèle par `groupBy`, ses sommes et ses bornes par `aggregate` ; à travers une relation, ou par jour sur un `DateTime`, les lignes sont lues par paquets de 900 et oubliées au fur et à mesure.
- **Emplacement** : deux items de registry, `data-viewercn-prisma` (serveur) et `data-viewercn-query` (hook), et une page `/prisma` du playground sur SQLite, remplie avec les données de démonstration.
- **Écritures** : la v1 est en lecture seule. Le développeur écrit sa mise à jour derrière `onItemChange` ; le hook permet de rafraîchir ; l'exemple montre une route complète.
- **Première livraison** : la table de bout en bout (zod, filtre, recherche, tri, scroll infini, comptes de groupes et de slices, portée, page `/prisma`), puis le board, puis les graphiques, puis la roadmap et le dashboard.

## Faits vérifiés (2026-12-20)

- `src/model/engine.ts` définit déjà `ViewRequest` (`q`, `query` analysée, `sort`, `group`, `slice`, `aggregate`), `ViewResponse` (`items`, `total`), `DataSource` (`query()` et `capabilities`) et `resolveView`.
- `ViewRequest` n'a pas de pagination, et `resolveView` calcule les groupes sur les seuls éléments reçus : avec des pages, ces chiffres seraient faux. Aucun composant React ne consomme `DataSource` ; `DataViewer` accepte une prop `result`.
- `fieldsFromSchema` lit un JSON Schema. La spécification initiale prévoit un provider `schema-zod` (Q4), qui n'est pas livré.
- Recherche libre côté client (`matchText`) : début d'un mot, dans tous les champs texte, sans casse.
- npm : `prisma` est à `8.0.0-rc.45` sous `latest` ; `@prisma/client` est à `7.10.1`. La documentation de Prisma 8 donne une API chaînée (`db.orm…where().limit()`), SQLite en accès anticipé.

## Board (deuxième livraison)

Chaque colonne a sa propre pagination (choix de l'utilisateur, contre une liste unique avec un bouton commun, qui laissait des colonnes vides en apparence). Le hook pose une requête pour les chiffres (`limit: 0`, `columnsBy` : comptes et sommes des colonnes, lignes de regroupement, tranches), puis une requête par colonne montrée qui contient des éléments (`only`, `itemsOnly`). La fin d'une colonne demande la suite quand elle arrive à l'écran, et reste un bouton pour le clavier.

- Les colonnes, les lignes de regroupement et leurs chiffres viennent du serveur, que leurs cartes soient chargées ou non.
- Le board bascule d'un seul coup quand toutes les réponses sont arrivées : sinon une carte déplacée n'est dans aucune colonne un instant, et le focus du clavier se perd avec elle.
- Avec des lignes de regroupement, les cartes d'une colonne arrivent ligne par ligne : la suite remplit les lignes du bas.
- Une limite de colonne se compare au compte du serveur.

## Graphiques (troisième livraison)

Le serveur construit le graphique : il lit, pour tous les résultats, les seules colonnes que le graphique dessine (et celles du tri), puis appelle le modèle du navigateur (`buildChartModel`). La réponse porte les séries, aucun élément. Le choix (celui de l'utilisateur) s'est fait contre une agrégation par la base, que Prisma ne sait faire ni par mois ni par relation et qui aurait demandé un second calcul à tenir identique, et contre l'envoi des colonnes au navigateur, dont la réponse grossit avec la base.

- `ViewRequest` porte `chart` (validé comme toute entrée) et `locale`, la langue des noms ; la date du jour est celle de la source.
- Les valeurs d'une liste sont lues triées : sans cela « data, ui » et « ui, data » feraient deux catégories.
- Coût : une ligne lue et gardée par résultat. Il faudra agréger en base au-delà de quelques centaines de milliers de lignes.

## Dashboard (quatrième livraison)

Chaque bloc est une vue lue pour elle-même (table paginée, board par colonne, graphique, statistique), tenue à l'intérieur du filtre et du slice du dashboard. Le dashboard, lui, ne demande que des nombres.

- `ViewRequest.within` (`q`, `slice`) s'ajoute aux filtres de la vue ; rien n'est compté en dehors. Le tri du dashboard départage les égalités de celui du bloc, comme dans le navigateur.
- `ViewResponse.aggregate` porte le calcul demandé sur tous les éléments : c'est le nombre d'une statistique. Une somme ou une moyenne lit une ligne par résultat.
- `useServerView` donne au dashboard de quoi lire ses blocs (`pages.held`) : l'application n'a rien à câbler.
- Les filtres suggérés dans un bloc viennent des éléments que ce bloc a reçus.

## Roadmap (cinquième livraison)

Les barres arrivent par pages, au fil du défilement vertical ; l'axe des dates, les marqueurs et les comptes par groupe portent sur tous les résultats dès la première page. Le choix (celui de l'utilisateur) s'est fait contre le chargement par période affichée, qui aurait changé les lignes à chaque défilement horizontal et fait perdre sa place au clavier.

- `ViewRequest.roadmap` porte les dates lues (`start`, `end`, `markers`) ; `ViewResponse.roadmap` le premier et le dernier jour, et les éléments de chaque jour marqué, réduits à leur titre, leur groupe et les colonnes lues. La même fonction (`summarizeRoadmap`) sert au navigateur.
- Un marqueur qui vise une ligne pas encore chargée lit les pages jusqu'à elle.
- Coût : le résumé est relu à chaque page, et il porte un élément par marque : avec un champ marqueur renseigné partout, sa taille suit celle du résultat.

## Sûreté des requêtes

Une requête vient d'un navigateur qui peut envoyer n'importe quoi.

- **Éprouvé au hasard** (`src/server/fuzz.test.ts`, graine fixe, sur les deux bases) : toute requête est servie ou refusée par `RequestError` ; la réponse d'un locataire est la même que l'autre ait des lignes ou non ; filtre, tri, groupes, sommes et graphiques sont ceux du navigateur. `FUZZ_SEED` et `FUZZ_RUNS` rejouent ou élargissent.
- **Écart connu** : le texte libre commence un mot après une espace ou l'un des signes `- ( [ / . , : " '` ; le navigateur accepte tout signe qui n'est ni lettre ni chiffre (`done_now` pour « now »).
- **Pré-sélection bornée** : au plus 10 termes sont donnés à `LIKE` avant la comparaison en mémoire (SQLite joint au plus 64 tables).

- **Le schéma choisit, il ne réécrit pas.** Les groupes, comptes, graphiques et filtres lisent la base : une transformation n'agirait que sur les éléments envoyés. Un champ avec `transform`, `preprocess`, `overwrite` (`trim`, `toLowerCase`…), `catch` ou `coerce` est refusé à la création de la source. Pour masquer une valeur, exposer une autre colonne.
- **`*` sans retour en arrière.** Les jokers sont comparés sans expression régulière, dans le navigateur comme sur le serveur : le temps suit la longueur du texte.
- **Travail borné.** Un filtre porte au plus 100 conditions et valeurs ; au-delà de 10, il est comparé en mémoire (SQLite ne prend pas la requête). Un regroupement ou des colonnes de board de plus de 200 valeurs sont refusés (`maxGroups`).
- **SQLite prend 998 valeurs par requête.** Aucune liste d'`id` trouvés n'est redonnée à la base, et les lignes sont lues par paquets de 900 ; une page est plafonnée à 899.
- Une requête refusée lève `RequestError` (réponse 400 dans l'exemple) : curseur étranger, limites dépassées.

## Hôtes

La source ne connaît pas HTTP : `query(corps, contexte, { signal })`. L'hôte authentifie, répond 400 à une `RequestError` et passe le signal de la requête ; une requête abandonnée ne lit plus rien après la requête SQL en cours. Éprouvé sur les deux bases avec Hono 4 et 5 et un routeur oRPC 1 (`src/server/hosts.test.ts`), avec un vrai aller-retour `Request`/`Response`.

## Constaté à l'implémentation (Prisma 7.10.1, SQLite)

- Le curseur de Prisma est juste avec des valeurs vides dans le tri (sans `LIMIT`, voir plus haut), mais s'arrête après les premières lignes quand le tri passe par une relation. Sur un élément supprimé il ne renvoie rien ; sur un élément sorti du filtre il continue.
- SQLite ignore la casse des lettres ASCII seulement, et `equals` la respecte. Pour répondre comme le navigateur, un texte comparé en entier (`title:login`) ou contenant une lettre accentuée est comparé en mémoire. La base réduit d'abord les lignes à lire avec `LIKE` sur le début de la valeur quand il est en ASCII ; sinon (`été`), toutes les lignes visibles sont lues. Sur PostgreSQL, `mode: "insensitive"` laisse la base répondre seule.
- Prisma n'échappe pas `%` et `_` : une condition de texte qui en contient est résolue en lisant les lignes visibles et en les comparant comme le navigateur.
- Une comparaison avec une valeur vide n'est ni vraie ni fausse en SQL : une négation ajoute les lignes vides.
- Une liste (relation vers plusieurs) se découpe et se compte élément par élément : la tranche `ui` contient tout ce qui porte `ui`.
- Le navigateur n'a que les pages reçues : les suggestions du filtre viennent des options des champs, et l'export n'exporte que les éléments chargés. Les autres layouts disent combien d'éléments ils montrent.

## Risques

- Un filtre comparé en mémoire (`%`, `_`, accent, casse stricte, plus de 10 conditions) lit les lignes à chaque requête : la page, les comptes et les groupes sont alors faits sur le serveur. À éviter au-delà de quelques dizaines de milliers de lignes sur SQLite ; PostgreSQL avec `mode: "insensitive"` laisse la base répondre.
- Plusieurs requêtes par réponse pour le résumé ; les comptes à travers une relation, et par jour sur un `DateTime`, lisent une ligne par résultat.
- Une réponse groupée compte chaque groupe : un champ à très nombreuses valeurs coûte autant de requêtes.
- La parité client / serveur du langage `q` repose sur une même liste de requêtes jouée par les deux (`src/server/source.test.ts`) : une syntaxe nouvelle doit y être ajoutée.

## PostgreSQL

Les suites de `src/server` tournent sur SQLite et sur PostgreSQL 18 (`pnpm run test:postgres`, ADR 0014) ; `src/server/types.postgres.test.ts` éprouve une colonne de chaque type, le moteur du navigateur servant de référence.

La source se crée avec `mode: "insensitive"`, et **la connexion doit être en UTC** :

```ts
new PrismaPg({ connectionString: process.env.DATABASE_URL, options: "-c TimeZone=UTC" })
```

`@prisma/adapter-pg` 7.10.1 lit et écrit mal les `timestamptz` quand le fuseau de la session n'est pas UTC (l'instant est décalé d'autant, à l'écriture comme à la lecture). L'adaptateur ne peut pas le corriger ; un test le constate, et échouera le jour où Prisma le corrigera.

| Colonne | Déclarée | Comportement |
|---|---|---|
| `String` | `z.string()` | Casse ignorée (`ILIKE`), accents respectés (« ete » ne trouve pas « été »), comme le navigateur. `%`, `_`, `\` dans une valeur sont comparés en mémoire. |
| Enum | `z.enum()` | Reconnu par `prisma.issue.fields` ; à travers une relation, à nommer dans `enums`. Jamais comparé à une valeur qu'il n'a pas. |
| `@db.Uuid` | `z.uuid()` | Comparé entier ; une partie (`3f*`, `>`) est comparée en mémoire ; pas de recherche libre. Déclaré `z.string()`, la base refuse la recherche. |
| `Int`, `BigInt` | `z.number()` | `>2.5` vaut `>2` ; hors bornes, rien ou tout. Une clé `BigInt` est paginée. À travers une relation, déclarer `z.int32()`. |
| `Decimal`, `Float` | `z.number()` | Nombres ; au-delà de la précision d'un nombre JavaScript, elle se perd. |
| `DateTime` (`@db.Date`, `timestamp`, `timestamptz`) | `z.date()` | Le jour UTC. L'année 0 n'existe pas : tout est après. |
| `Json` | refusé | À la création de la source : exposer une colonne. |
| Liste native (`String[]`) | refusée | Lire la liste à travers une relation. |

- **Ordre du texte** : celui de la collation de la base. Le navigateur ordonne par code de caractère ; une colonne ou une base en `C.UTF-8` donne le même ordre, et c'est la base de test. Avec une collation linguistique, l'ordre est celui de la base.
- **Octet NUL** : refusé (`RequestError`), aucune base ne le garde.

## Volumes et index

`src/server/volume.postgres.test.ts` éprouve 200 000 lignes (4 locataires) : plans `EXPLAIN` des premières pages sans tri ni balayage, pages suivantes sans ligne de trop, 60 pages sur des égalités sans perte ni doublon, comptes et sommes faits par la base.

**Index recommandés** : la portée d'abord (`project`), puis la colonne triée, puis `id`.

```prisma
@@index([project, id])
@@index([project, title, id])     // un par colonne triée ou groupée
```

Un tri descendant demande son propre index, que le schéma Prisma ne sait pas écrire pour une colonne à vides ; dans une migration :

```sql
CREATE INDEX ON "Ticket" (project, estimate DESC NULLS LAST, id);
```

La recherche libre (`ILIKE '%mot%'`) n'a pas d'index utile sans `pg_trgm` :

```sql
CREATE EXTENSION pg_trgm;
CREATE INDEX ON "Ticket" USING gin (title gin_trgm_ops);
```

**Ce qui croît avec le résultat** (à surveiller au-delà de quelques centaines de milliers de lignes par portée) : un graphique, une roadmap et un ordre que la base ne sait pas faire tiennent en mémoire une ligne par résultat ; un filtre comparé en mémoire lit les lignes que `LIKE` n'a pas écartées ; un décalage parcourt l'index jusqu'à la page. Le compte total lit toute la portée filtrée.

**Borne** : `maxGroups` (200) vaut pour les groupes, les colonnes et les tranches.

Une colonne déclarée obligatoire dans le schéma zod doit l'être dans la base (`NOT NULL`) : c'est ce qui choisit la façon de paginer.

## Reporté

Aucune question reportée.

## Fils ouverts

Aucun. Le seul fil (pagination et informations d'ensemble) a été réglé par la décision « une page et un résumé ».
