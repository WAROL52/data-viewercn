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
- **Pagination** : jeton opaque (`next`), appuyé sur le curseur de Prisma avec `id` comme dernier critère de tri. On ne saute pas à une page donnée.
- **Relations** : vers un seul (responsable, projet), filtre, recherche, tri et comptes ; vers plusieurs (étiquettes), filtre, recherche et affichage, sans tri (les capacités le désactivent).
- **Comptes et agrégats** : sans SQL brut. `groupBy` quand c'est possible, sinon un comptage par valeur connue ; pour les dates, la seule colonne est lue puis regroupée en mémoire.
- **Emplacement** : deux items de registry, `data-viewercn-prisma` (serveur) et `data-viewercn-query` (hook), et une page `/prisma` du playground sur SQLite, remplie avec les données de démonstration.
- **Écritures** : la v1 est en lecture seule. Le développeur écrit sa mise à jour derrière `onItemChange` ; le hook permet de rafraîchir ; l'exemple montre une route complète.
- **Première livraison** : la table de bout en bout (zod, filtre, recherche, tri, scroll infini, comptes de groupes et de slices, portée, page `/prisma`), puis le board, puis les graphiques, puis la roadmap et le dashboard.

## Faits vérifiés (2026-12-20)

- `src/model/engine.ts` définit déjà `ViewRequest` (`q`, `query` analysée, `sort`, `group`, `slice`, `aggregate`), `ViewResponse` (`items`, `total`), `DataSource` (`query()` et `capabilities`) et `resolveView`.
- `ViewRequest` n'a pas de pagination, et `resolveView` calcule les groupes sur les seuls éléments reçus : avec des pages, ces chiffres seraient faux. Aucun composant React ne consomme `DataSource` ; `DataViewer` accepte une prop `result`.
- `fieldsFromSchema` lit un JSON Schema. La spécification initiale prévoit un provider `schema-zod` (Q4), qui n'est pas livré.
- Recherche libre côté client (`matchText`) : début d'un mot, dans tous les champs texte, sans casse.
- npm : `prisma` est à `8.0.0-rc.45` sous `latest` ; `@prisma/client` est à `7.10.1`. La documentation de Prisma 8 donne une API chaînée (`db.orm…where().limit()`), SQLite en accès anticipé.

## Risques et points à vérifier à l'implémentation

- Ce que Prisma 7 permet sur SQLite pour ignorer la casse (accents compris) : non vérifié ; les tests de parité avec le moteur client doivent le montrer.
- Le curseur de Prisma 7 avec plusieurs tris, des valeurs vides ou un tri sur une relation : non vérifié. Si l'élément repère est supprimé entre deux pages, l'adaptateur doit le détecter et recharger depuis le début.
- La conversion du schéma zod en JSON Schema (dates, transformations) : à essayer sur la version de zod retenue.
- Plusieurs requêtes par réponse pour le résumé ; les comptes par date lisent une ligne par résultat.
- Parité client / serveur du langage `q` (`@me`, `@today`, `@current`, plages, `has:` / `no:`) : une même suite de tests doit couvrir les deux.
- Le contrat `ViewRequest` / `ViewResponse` change : la spécification principale (`data-viewercn-design.md`, Q3 et Q17) sera à mettre à jour dans le commit qui l'implémente.
- Le playground prend Prisma et SQLite en dépendances de développement, avec génération et remplissage de la base avant lancement.

## Reporté

Aucune question reportée.

## Fils ouverts

Aucun. Le seul fil (pagination et informations d'ensemble) a été réglé par la décision « une page et un résumé ».
