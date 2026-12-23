# data-viewercn : composants de vue de données installables via shadcn

## Résumé

data-viewercn est une registry shadcn de vues de données (Table, Board, Roadmap, Chart, Dashboard) dans le style de GitHub Projects. Un cœur sans framework ni DOM porte le modèle de champs, l'état de vue, la sérialisation URL, le moteur filtre/tri/groupe, les agrégats et le modèle de chart. Un adaptateur React (v1 uniquement) fournit les composants, la personnalisation à trois niveaux, le détail d'item (sheet ou dialog) et le menu d'actions « ⋯ ». L'état complet d'une vue vit dans l'URL ; les vues sauvegardées (onglets) et les dashboards passent par un `ViewStore` branchable. Le traitement des données est client par défaut, ou serveur via une requête normalisée et des capacités déclarées. L'i18n livre en/fr et peut déléguer à la lib de l'application. Un prototype navigable du comportement décidé est dans [docs/data-viewercn-visual.html](data-viewercn-visual.html) (version 10).

## Terms

- **Vue** : configuration nommée d'affichage (layout Table/Board/Roadmap/Chart/Dashboard + champs, groupement, tri, filtre) appliquée à un jeu de données. Avoid : page, écran, view mode.
- **État de vue** : ensemble des valeurs (layout, filtre, tri, groupement, champs visibles, slice, agrégat, item ouvert…) sérialisé dans l'URL. Avoid : settings, préférences.
- **Vue sauvegardée** : état de vue nommé, persisté par le `ViewStore` (localStorage par défaut) et rappelable via un onglet. Avoid : favori, preset.
- **Cœur** : partie sans framework ni DOM : modèle de champs, état de vue, (dé)sérialisation URL, moteur filtre/tri/groupe, agrégats, modèle de chart. Avoid : engine, lib.
- **Schema provider** : petit adaptateur optionnel qui lit la structure d'un schéma (champs, types, enums) et la convertit en définitions de champs data-viewercn. Avoid : parser, driver.
- **Slice** : panneau latéral qui liste les valeurs d'un champ avec leurs compteurs et restreint les items affichés à la valeur choisie, commun à tous les layouts. Avoid : facette, filtre latéral.
- **Swimlane** : regroupement horizontal d'un Board par un champ, en plus des colonnes ; c'est le « group by » du Board. Avoid : ligne, couloir.

## Why

Intention d'origine : « Arrêter de recoder en dur les composants et logiques d'affichage de données côté front. Créer une registry shadcn de composants agnostiques (ui-sdk + Standard Schema) avec état de vue stocké dans l'URL, vues sauvegardables, i18n en/fr, style GitHub Projects. » Le but est qu'une URL partagée redonne exactement la même vue, et que tout soit personnalisable tout en gardant un style shadcn par défaut.

## Locked decisions

### Q1. Portée framework de la v1 (durable)

**Décision : A.** Cœur framework-free + adaptateur React uniquement en v1 ; l'architecture permet d'ajouter d'autres adaptateurs plus tard. Le cœur est prouvé tôt par un test sans DOM. Le fil de discussion a relevé que le Chart est le point limitant (shadcn chart est React), ce qui a donné Q5.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Cœur framework-free + React seul en v1** | good | good | mixed | good |
| B. Multi-framework dès la v1 | mixed | mixed | poor | poor |
| C. React seul, sans promesse d'agnosticisme | good | good | poor | good |

Rejetées : B multiplie 5 layouts par N frameworks et les tests ; C ferme la porte à d'autres frameworks (risque poor), alors que A la garde ouverte au même coût.

### Q2. Source des métadonnées de champs (durable)

**Décision : C** (choisie par l'utilisateur, la recommandation était A). Champs explicites (`defineFields({ status: field.select({options}), due: field.date() })`) avec un helper `fieldsFromSchema(schema)` qui pré-remplit depuis le JSON Schema quand il est disponible. Inspiration : autoform. Le Standard Schema sert à valider et typer.

Ajout : `inferFields(items)` propose des champs à partir d'éléments d'exemple, pour qui n'a pas de schéma (le builder s'en sert). `id`, les objets et les listes sont laissés de côté ; un texte dont les valeurs se répètent (douze au plus, quarante caractères au plus) devient un choix ; le résultat est un point de départ à relire.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| A. Définition explicite, Standard Schema pour valider/typer | good | good | good | good |
| B. Tout dériver du JSON Schema exporté par la lib | mixed | mixed | poor | good |
| **C. Explicite + helper `fieldsFromSchema`** | good | good | mixed | mixed |

Rejetées : A reste un sous-ensemble de C, mais l'utilisateur voulait le pré-remplissage depuis le schéma ; B ne porte ni couleurs d'options, ni libellés i18n, ni icônes, qui n'existent dans aucun schéma de validation.

### Q3. Où se fait le filtrage, tri et groupement (durable)

**Décision : A.** Deux modes derrière la même interface : `data=[...]` (traitement client par défaut) ou `query` callback / `manual` (le dev reçoit la requête normalisée et fournit les lignes et le total). Une même suite de tests couvre les deux modes. Le mode serveur déclare ce qu'il sait faire (voir Q17).

Pour une base lue par Prisma, une source toute faite pagine ce mode serveur (voir [prisma-adapter-design.md](prisma-adapter-design.md)) : `ViewRequest` porte `cursor`, `limit` et `sliceBy` (et, pour un board lu colonne par colonne, `columnsBy`, `only` et `itemsOnly` ; pour un graphique, `chart` et `locale`, la réponse portant le modèle construit ; pour un bloc de dashboard, `within`, et `aggregate` en réponse ; pour une roadmap, `roadmap`), et `ViewResponse` porte `next`, les groupes, les colonnes et les tranches comptés sur tous les résultats. Les valeurs d'une liste s'écrivent séparées par des virgules.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Client par défaut ou serveur via requête normalisée** | good | good | mixed | mixed |
| B. Client seul en v1 | mixed | good | mixed | good |
| C. Serveur seul, aucun moteur | poor | mixed | mixed | good |

Rejetées : B bloque les gros jeux de données ; C n'offre aucun comportement par défaut à la GitHub Projects.

### Q4. Lire la structure d'un schéma sans dépendre de zod/yup/joi (durable)

**Décision : C.** Interface `SchemaProvider` dans le cœur ; providers par lib en items de registry séparés (chacun importe sa lib dans son seul fichier) ; JSON Schema comme provider de repli générique. En v1 on commence par zod seul et on documente comment écrire le sien. Validation via Standard Schema.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| A. Providers par lib en items séparés | good | good | mixed | mixed |
| B. Standard JSON Schema uniquement | mixed | mixed | mixed | good |
| **C. Providers par lib + repli JSON Schema** | good | good | mixed | mixed |

Rejetées : A laisse les libs sans provider sans solution ; B perd la fidélité (enums, optionnels, descriptions, métadonnées).

### Q5. Moteur de chart (durable)

**Décision : A.** Le cœur produit un modèle de chart (séries, axes, légendes, statistiques) indépendant de la lib ; l'adaptateur React le rend avec shadcn chart/Recharts ; les autres frameworks fourniront leur renderer plus tard. Le modèle est validé par un renderer de test sans DOM pour qu'il n'épouse pas Recharts. La configuration est décrite en Q22.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Modèle de chart dans le cœur, rendu par l'adaptateur** | good | good | mixed | good |
| B. Moteur unique framework-agnostic (uPlot, Chart.js, ECharts) | mixed | mixed | mixed | mixed |
| C. SVG maison avec les behaviors ui-sdk | mixed | mixed | poor | poor |

Rejetées : B perd shadcn chart et son style ; C est un gros chantier pour un rendu limité aux types simples.

### Q6. État de vue dans l'URL (durable)

**Décision : A.** Paramètres séparés lisibles (`?layout=board&q=-criticité:Facultative&sort=due:asc&group=status&fields=title,status`), plus un adaptateur d'URL (`history` natif par défaut, adaptateurs routeur optionnels). Le schéma de paramètres est figé et versionné pour ne pas casser les liens partagés. Les clés ajoutées ensuite : `columns`, `slice`, `sliceValue`, `aggregate`, `zoom`, `chart`/`x`/`y`, `item` (Q26).

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Paramètres séparés lisibles + adaptateur d'URL** | good | good | good | good |
| B. Un seul paramètre compact encodé | poor | mixed | mixed | good |
| C. Identifiant court + état ailleurs | mixed | poor | poor | good |

Rejetées : B est illisible et non débogable ; C casse le partage (l'état n'est pas dans le lien).

### Q7. Édition des données en v1 (durable)

**Décision : B.** Édition dès la v1 via callback `onItemChange(item, patch)` : cellules éditables par type de champ, drag-and-drop du Board et de la Roadmap, validation par le Standard Schema. Le cœur ne mute jamais lui-même : il passe un patch, le développeur persiste (optimiste, rollback et erreurs côté dev).

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| A. Lecture seule, points d'extension non branchés | mixed | good | good | good |
| **B. Édition complète dès la v1** | good | mixed | mixed | mixed |
| C. Édition limitée au Board et à la Table | good | good | mixed | good |

Rejetées : A retire l'essentiel de l'intérêt du Board et de la Roadmap ; C exclut le resize de la Roadmap alors que l'objectif est « exactement » GitHub Projects.

### Q8. Mécanisme de personnalisation (durable)

**Décision : A.** Trois niveaux : registre global de renderers par type de champ, surcharge par définition de champ, slots/props de rendu sur chaque layout (`renderCell`, `renderCard`, `renderBar`) ; classes via `className`/`data-slot`. Priorité : champ > global > défaut, documentée et testée.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Trois niveaux (global, champ, slots de layout)** | good | good | good | mixed |
| B. Code copié uniquement | poor | mixed | poor | good |
| C. Renderers par type de champ seulement | mixed | mixed | mixed | good |

Rejetées : B oblige à modifier les fichiers copiés ; C n'offre aucune couture sur le rendu des layouts.

### Q9. Configuration d'un Dashboard (durable)

**Décision : B.** Un Dashboard est une vue sauvegardée dont la définition (JSON) vit dans un `ViewStore` branchable : localStorage par défaut, le dev peut fournir son API. L'URL ne contient que l'identifiant et les filtres globaux. Avec seulement localStorage, un lien de dashboard ne marche que sur la même machine : il faut le dire clairement et prévoir « exporter/copier la définition ». La structure de la définition est précisée en Q23.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| A. Configuration complète dans l'URL, repli localStorage | mixed | mixed | mixed | mixed |
| **B. Dashboard = vue sauvegardée dans un `ViewStore`** | good | good | mixed | good |
| C. Dashboard défini en code par le dev | poor | good | good | good |

Rejetées : A produit des URL trop longues et illisibles ; C ne permet pas à l'utilisateur de composer son dashboard.

### Q11. Découpage de la registry (durable)

**Décision : A.** Un item par brique : `data-viewercn` (cœur), `…-react` (provider, barre d'onglets, filtre, menu View), un item par layout (`table`, `board`, `roadmap`, `chart`, `dashboard`), un par schema provider (`schema-zod`…), un par langue, et `slice-panel`. Un script de vérification installe chaque item dans un projet vierge. Modèle : api-storecn.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Un item par brique** | good | good | good | good |
| B. Un seul gros item | mixed | mixed | mixed | good |
| C. Cœur + un item « tout React » + providers | mixed | good | good | good |

Rejetées : B et C font installer Recharts à qui n'utilise que la Table.

### Q12. Syntaxe de recherche/filtre `q` (durable)

**Décision : A** (choisie par l'utilisateur, la recommandation était C). Langage type GitHub : `champ:valeur`, `-champ:valeur`, valeurs multiples `a,b`, plages `1..5`, `>=`/`<=`, dates relatives (`@today`), guillemets pour les valeurs avec espaces, texte libre ; parseur dans le cœur, AST exposé pour le mode serveur ; barre de saisie avec autocomplétion et popup d'aide (liste des champs, puis de leurs valeurs). Les opérateurs logiques sont décidés en Q21. L'AST doit être stable dès la v1.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Langage de requête complet type GitHub** | good | good | mixed | mixed |
| B. Filtres structurés uniquement | mixed | good | good | good |
| C. Sous-ensemble minimal en v1 | good | good | good | good |

Rejetées : B n'a pas la syntaxe texte voulue ; C a été écartée par l'utilisateur au profit du périmètre complet.

### Q13. URL contre vue sauvegardée (durable)

**Décision : A.** L'URL est toujours la vérité et contient l'état complet. Un onglet = une vue sauvegardée (id + base) ; si l'état de l'URL diffère de la base, l'onglet affiche « modifié » avec Enregistrer / Annuler ; sans paramètres, on charge la vue par défaut (Q24).

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. L'URL prime, onglet « modifié » si écart** | good | good | good | good |
| B. URL = id + diff par rapport à la vue | mixed | mixed | poor | good |
| C. Les vues sauvegardées priment au chargement | poor | poor | poor | good |

Rejetées : B dépend de la vue sauvegardée pour être lisible ; C casse « même URL = même affichage ».

### Q15. Slice by (durable)

**Décision : A.** Concept à part : clé d'état `slice=champ` + `sliceValue=…` dans l'URL, panneau latéral livré (item registry `slice-panel`) avec valeurs, descriptions, compteurs et « Show empty values », combiné en ET avec `q`. Le contrat d'agrégat (compteurs) doit être défini pour l'adaptateur serveur.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Concept à part avec clé d'état et panneau** | good | good | mixed | good |
| B. Composant qui écrit dans `q` | mixed | mixed | good | good |
| C. Hors v1 | poor | good | good | good |

Rejetées : B pollue `q` et ne sauvegarde pas l'état propre du slice ; C retire une fonction centrale du style GitHub Projects.

### Q17. Tri multi-champs et capacités serveur (durable)

**Décision : A.** L'état contient une liste de tris ordonnés ; l'adaptateur déclare `capabilities.maxSortFields` (illimité en mode client, valeur du dev en mode serveur) et le menu View désactive l'ajout au-delà. Le mécanisme de capacités est réutilisable pour le groupement, les agrégats et la recherche.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Liste de tris + `capabilities.maxSortFields`** | good | good | good | good |
| B. Un seul champ de tri | mixed | good | good | good |
| C. Toujours 2 champs maximum | good | mixed | mixed | good |

Rejetées : B appauvrit l'UX ; C promet à l'UI un tri que le back ne sait peut-être pas faire.

Précisions du 2026-12-23 (le fuzz les a imposées, serveur et navigateur d'accord) : une borne qui n'est pas un jour réel (`due:<bientot`, `2026-02-31`) ne garde rien ; le texte libre cherche dans chaque valeur d'une liste, jamais à cheval sur deux ; un nom de champ n'est que ce que les champs déclarent (`constructor` est un champ inconnu).

### Q21. Opérateurs logiques dans `q` (durable)

**Décision : A.** ET implicite entre conditions (ou `AND` explicite), `OR` entre groupes de conditions, `-` ou Exclude pour exclure ; pas de parenthèses en v1 ; l'AST est un arbre dès le départ pour pouvoir les ajouter sans changer le format des URL. La popup d'aide propose, après la liste des champs, AND, OR et Exclude. Chaque condition s'affiche comme un petit badge discret avec une croix au survol et une croix à droite pour tout effacer.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. ET implicite, OR entre groupes, exclusion, sans parenthèses** | good | good | good | good |
| B. Logique booléenne complète avec parenthèses | mixed | good | mixed | poor |
| C. ET implicite et exclusion seulement, pas de OR | mixed | mixed | good | good |

Rejetées : B demande un parseur et un éditeur plus complexes ; C ne couvre pas le besoin courant « statut:Done OR statut:Ready ».

### Q22. Configuration d'un Chart (durable)

**Décision : A.** Clé `chart` dans l'état de vue : `type`, `x`, `group`, `y:{agg, field}`, légende (afficher, valeurs et pourcentages, position), cartes de statistiques (total, nombre d'items, moyenne par X, médiane, minimum, maximum, part du premier, une carte par série), tableau de données optionnel, et les options propres au type. Un registre de types décrit, pour chaque type, les options qui s'appliquent ; le panneau « Configure chart » n'affiche que celles-là. Types v1 : bar, stacked bar, column, stacked column, line, area, pie. Options par type : valeurs affichées et tri (bar, column) ; valeurs et normalisation à 100 % (empilés) ; points (line) ; donut, pourcentages et nombre maximal de tranches avec « Other » (pie).

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Clé `chart` d'état de vue + registre de types** | good | good | mixed | mixed |
| B. Petit jeu fixe, sans options propres au type | mixed | good | good | good |
| C. Registre ouvert, le dev enregistre ses types | good | mixed | poor | poor |

Rejetées : B ne reproduit pas GitHub Insights et n'a ni légende riche ni cartes de statistiques ; C ajoute une API publique de plus à figer avant que les types de base soient éprouvés.

### Q23. Modèle de grille du Dashboard (durable)

**Révision (2026-12-20), à la demande de l'utilisateur : des sections à disposition prédéfinie remplacent la décision D ci-dessous.** Le dashboard est une page lue de haut en bas : des `sections` `{id, layout, height}` qu'on ajoute une à une, chacune découpée en emplacements par une disposition choisie sur vignettes, à la manière de l'ancrage des fenêtres de Windows (une ; deux moitiés ; 2/3 et 1/3 ; 1/3 et 2/3 ; trois tiers ; une moitié et deux empilés, ou l'inverse ; quatre quarts ; et, coupées en travers : deux ou trois bandes, une bande sur deux tiers, trois cartes au-dessus ou au-dessous d'une large ; et une large à côté de trois cartes empilées, ou six cartes en 3 × 2, soit quinze dispositions). La grille d'une section a six colonnes et six lignes. Chaque emplacement est vide ou tient un bloc `{id, kind, title, section, slot, q, config}`. La disposition se change (un bloc qui n'a plus de place prend un emplacement libre, sinon descend dans une nouvelle section juste en dessous : rien n'est supprimé), les sections se déplacent par leur poignée ou leur menu, se dupliquent, se suppriment et ont trois hauteurs. Un bloc glissé sur un emplacement occupé échange sa place avec lui, à la souris, au clavier ou par un agent (comportement inspiré de [Swapy](https://swapy.tahazsh.com/) ; la bibliothèque, sous GPL-3.0, n'est pas utilisée : UI SDK fournit `createReorder` et `createTransfer`). Une section sans bloc ne se montre qu'en édition. Les colonnes par ligne et les fusions de la décision D disparaissent. Un bloc est une table, un board, une roadmap, un chart, un nombre (stat) ou une note. Sauf la note, chacun est un `DataViewer` à part sur les items du dashboard : son état de vue (filtre, menu View, menu du chart, calcul du nombre) est gardé dans le bloc sous la forme des paramètres d'URL d'une vue enregistrée (`view`), et n'atteint jamais l'URL. La hauteur d'un bloc est fixée par sa section et sa vue défile dedans. En édition, un bloc se renomme et se porte par sa seule poignée, pour que les glissers à l'intérieur (cartes, barres) restent à la vue. `useStoredDashboard` garde toute la définition dans le `localStorage` (`data-viewercn:dashboard`), relue par `parseDashboard`, qui écarte ce qu'il ne reconnaît pas ; il n'y a pour l'instant qu'un dashboard par clé, pas un par vue enregistrée (écart avec Q9, à reprendre avec le `ViewStore`).

**Décision : D**, confirmée par l'utilisateur après réouverture. Le grill avait d'abord accepté A ; la demande suivante (colonnes par ligne, fusion de lignes et de colonnes) dépassait A sans aller jusqu'à B.

Le dashboard est une liste de lignes `{id, cols (1, 2, 3, 4 ou 6), height}` ; chaque section a `{id, kind, title, row, span, rowSpan, q, config}`. `span` fusionne des colonnes de sa ligne, `rowSpan` fusionne jusqu'à 3 lignes. Types de sections v1 : chart (qui réutilise toute la configuration de Q22), carte de stat, table, texte. Chaque section a son propre filtre `q`, appliqué en plus des filtres du dashboard. On peut ajouter, dupliquer, supprimer une section, et ajouter, déplacer ou supprimer une ligne. Les sections se réordonnent par glisser-déposer, y compris d'une ligne à l'autre, et au clavier avec ‹ ›. Une grille CSS à 12 colonnes limite le nombre de colonnes par ligne à 1, 2, 3, 4 ou 6 ; les trous dus aux fusions sont tolérés et laissés vides. Pas de positions libres ni de redimensionnement à la souris.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| A. Grille à N colonnes identique, une largeur par section | mixed | good | good | mixed |
| B. Grille libre x/y/w/h type grid-stack | good | mixed | poor | poor |
| C. Sections définies en code, ordre et masquage seulement | poor | good | good | good |
| **D. Grille par lignes, colonnes par ligne, fusion de colonnes et de lignes** | good | good | mixed | mixed |

Rejetées : B demande un moteur de grille, du redimensionnement et une gestion des collisions ; C ne permet pas à l'utilisateur de composer son dashboard ; A ne permet ni colonnes différentes par ligne ni fusion de lignes.

### Q26. Détail d'un item (durable)

**Décision : A.** Prop `detail` : `{ mode: sheet | dialog | none, side, render(item, ctx), onOpen(item) }`. La bibliothèque fournit le conteneur (shadcn Sheet/Dialog : fond, focus, Échap, précédent/suivant) ; le contenu est rendu par le dev avec `render`, ou par un rendu par défaut généré depuis les définitions de champs (Q2) et modifiable via `onItemChange` (Q7). Le clic sur une ligne de Table, une carte de Board, une barre ou un titre de Roadmap, ou l'action « Open item », l'ouvre ; l'item ouvert est dans l'URL (`item=<id>`) ; `none` appelle seulement `onOpen`. Si l'item a disparu du jeu de données, le tiroir se ferme.

| Option | UX | Correct | Risk | Cost |
|---|---|---|---|---|
| **A. Prop `detail` : conteneur fourni, contenu choisi par le dev** | good | good | mixed | mixed |
| B. Seulement un callback `onItemOpen` | mixed | good | good | good |
| C. Sheet intégrée à formulaire fixe | mixed | mixed | mixed | good |

Rejetées : B oblige chaque projet à refaire un conteneur accessible ; C ne permet pas le rendu personnalisé voulu.

## Routine choices

- **Q10 (i18n)** : option C. Dictionnaires intégrés en/fr par défaut, avec option `t` pour déléguer à la lib de l'application ; dates et nombres via `Intl`. Deux chemins à tester.
- **Q14 (ordre de livraison)** : option A. Cœur → Table → Board → Chart → Roadmap → Dashboard.
- **Q16 (groupement)** : option A. Une clé `group` partagée par tous les layouts (Table : groupes repliables ; Board : swimlanes ; Roadmap : groupes) + une clé `columns` propre au Board (par défaut Status).
- **Q18 (agrégats)** : option C (réponse A rouverte et remplacée après la capture GitHub Insights). `aggregate` = `count` (défaut) ou somme, moyenne, minimum, maximum d'un champ numérique ou date ; affiché dans les compteurs de groupe, de colonne, de swimlane et de slice, et sur l'axe Y du Chart. En mode serveur chaque opération est déclarée dans les capacités (comme `maxSortFields`).
- **Q19 (périmètre Roadmap)** : option A. Dates début/fin configurables, zoom jour/semaine/mois/trimestre/année, drag et resize, ligne « aujourd'hui », group/sort/slice/sum, truncate titles et show date fields. Marqueurs : sur des champs date (voir « Roadmap ») ; les marqueurs d'itération et de milestone restent différés.
- **Q20 (contenu d'une vue)** : option A. Une vue stocke layout, `fields` (ordre + largeurs), filtre, tri, group, columns, slice, aggregate, `chart`, `dash` et options de layout. « Add field » est hors périmètre (les champs viennent du dev).
- **Q24 (gestion des onglets)** : option A. Menu ▾ par onglet : renommer (aussi par double-clic), dupliquer, supprimer avec confirmation, enregistrer / enregistrer sous / annuler les modifications, vue par défaut, sauvegarde automatique par vue, réordonnement par glisser-déposer et par boutons ← →. Le `ViewStore` expose `create`, `rename`, `delete`, `reorder`, `set`, `setDefault`.
- **Q25 (actions « ⋯ » sur les items)** : option A. Prop `actions` : liste d'objets `{id, label, icon, group, danger, visible(item), disabled(item), onSelect(item)}` ; le même menu « ⋯ » est livré pour Table, Board et Roadmap ; les actions n'ont pas de comportement intégré (le dev change les données via ses callbacks, comme en Q7) ; le menu reste un slot remplaçable (Q8).

## Verified facts

- Autoform n'utilise pas Standard Schema pour la structure : il a un provider par lib (`@autoform/zod`, yup, joi) qui lit les internes de chaque lib, plus un helper `fieldConfig`. Standard Schema seul ne donne que `validate` et les types ; l'introspection exige un provider par lib ou le Standard JSON Schema.
- GitHub Projects (captures de l'utilisateur) : Group by sur un seul champ avec « No grouping » et groupes repliables avec compteur ; Sort by jusqu'à 2 champs avec mode `manual` ; Field sum Count/Estimate ; Slice by avec panneau de valeurs, descriptions, compteurs et « Show empty values » ; Board avec Column by et Swimlanes ; Roadmap avec Dates, Zoom level, Markers, Truncate titles, Show date fields ; vue modifiée avec point bleu et Save view / Discard ; « New view » et « Duplicate view ». Clés d'URL observées : `groupedBy[columnId]`, `sliceBy[columnId]`, `sortedBy`, `layout`.
- GitHub Insights « Configure chart » : Layout (par exemple Stacked bar), X-axis, Group by (optional) et Y-axis (Count of items, Sum, Average, Minimum, Maximum of a field).
- La barre de recherche de GitHub Projects ouvre une popup listant « Is », les champs, puis AND, OR et Exclude.
- Le rendu de shadcn chart repose sur Recharts (React).
- Le prototype v10 a été vérifié par des tests automatiques sur une page simulée (types de chart, layouts, sections du dashboard, menus) mais pas ouvert dans un navigateur par l'assistant.

## Risks

- Le cœur peut laisser fuiter des idées React, ce qui rendrait douloureux un second adaptateur (Q1) : le prouver par un test de cœur sans DOM.
- Le modèle de chart peut épouser Recharts s'il n'est pas validé avec un renderer sans DOM (Q5), et il doit accepter les variantes de Q22 (empilé, normalisé à 100 %, tranches « Other », statistiques).
- Deux modes de traitement (client/serveur) à garder cohérents, surtout Board (colonnes + comptes), Chart (agrégations), Slice (compteurs) et statistiques (Q3, Q15, Q18, Q22) ; chaque agrégat doit être déclaré dans les capacités du mode serveur (Q17, Q18).
- Chaque schema provider suit les versions de sa lib (zod v3/v4/mini) ; commencer par zod seul (Q4).
- Le schéma de paramètres d'URL est figé : le changer casse les liens déjà partagés ; il doit être versionné (Q6). L'AST de `q` doit rester stable (Q12, Q21) et le paramètre `item` (Q26) aussi.
- L'URL peut devenir longue pour des vues très configurées (Q6, Q13).
- Édition : optimiste, rollback et erreurs sont à la charge du dev ; le contrat `onItemChange` et les `actions` (Q25) doivent être clairs (Q7).
- Avec seulement localStorage, un lien de dashboard ne marche que sur la même machine (Q9).
- Q12 couvre le langage complet (dates relatives, autocomplétion, popup d'aide) : c'est un chantier à lui seul.
- La Roadmap est le layout le plus lourd à écrire et à tester (échelle de temps, drag, resize, zoom) (Q19).
- Le Dashboard par lignes (Q23) peut laisser des trous après des fusions de lignes avec un nombre de colonnes différent par ligne ; la grille CSS à 12 colonnes limite les choix.
- Plus d'items de registry à versionner et un graphe de `registryDependencies` à garder cohérent (Q11).
- Le `ViewStore` devient une API publique importante (Q9, Q24) : six méthodes à figer.

## Deferred

- Marqueurs de la Roadmap sur itérations et milestones : à rouvrir quand le cœur gérera un type de champ « itération ». Les marqueurs sur champs date sont livrés.
- Adaptateurs pour d'autres frameworks (Vue, Svelte, Solid…) : à rouvrir quand le cœur est prouvé sans DOM.
- Providers de schéma autres que zod (valibot, yup, joi) : à ajouter ensuite ; le JSON Schema sert de repli.
- « Add field » (champs créés par l'utilisateur) : à rouvrir si un besoin de champs calculés apparaît.
- « Show hierarchy » (parents/sous-items) et « Show agent sessions » de GitHub Projects : non retenus.
- Parenthèses dans `q` (Q21) : à ajouter sans changer le format des URL, l'AST étant déjà un arbre.
- Registre de types de chart ouvert aux développeurs (option C de Q22) : à rouvrir quand les types de base sont éprouvés.
- Vues partagées ou privées avec permissions (option C de Q24) : hors périmètre d'un composant d'affichage.
- Grille libre x/y avec redimensionnement à la souris pour le Dashboard (option B de Q23) : à rouvrir si la grille par lignes se révèle trop limitée.

## Open threads

- Aucun point de discussion n'est resté sans décision. Les fils de Q1 (chart agnostique) et de Q2 (inspiration autoform) ont été traités par Q5 et Q4.

## Mise en œuvre (v0.0.0)

- **Performance** : la hauteur d'un layout est écrite sur son élément, pas gardée dans un état ; les formateurs `Intl` sont réutilisés (`src/model/intl.ts`) ; `Layouts` et `Toolbar` sont mémoïsés et `DataViewer` garde un contexte stable quand l'application écrit ses callbacks en ligne. La table et la roadmap ne rendent que les lignes en vue (`use-virtual-rows.ts`) : la recherche du navigateur (Ctrl+F) ne trouve pas les autres. Les noms de groupe, la ligne qui a le focus et celle qu'un marqueur vise restent rendus. Un changement fait par un geste (déplacer une carte ou une barre, éditer une cellule) et refusé par `onItemChange` ou par le calendrier s'affiche au-dessus de la vue (`Layouts`, `role="alert"`, « Non enregistré : … », fermable) ; le panneau de détail le dit dans le champ. Personnalisation : tout vient du thème shadcn (`--background`, `--primary`, `--radius`…), des propriétés `--chart-*` (huit séries, `--chart-neutral`, et les dégradés et zones lus par `readScale` parce qu'un `var()` ne se grade pas), des hauteurs `--dv-row-height` et `--dv-head-height`, de `locale`, `messages` et `t` pour la langue (`defaultDashboard(t)` pour les titres de départ) ; la page « Personnaliser » du site donne les étapes. Un `onItemChange` qui lève une exception est un changement refusé (« Le changement n'a pas pu être enregistré »). Un champ `select` propose ses options pendant la saisie (`datalist`, `choices.tsx`). Le board rend les 12 premières cartes de chaque colonne, puis 30 de plus quand la fin vient en vue ou que la dernière reçoit le focus (`board-reveal.tsx`) ; les cartes rendues restent, pour le glisser-déposer et le clavier. `itemActions` se lit avec `useItemActions()`, plus dans `useViewer()`.

- **Site** : `site/` est la documentation et la démo, exportée en fichiers statiques pour GitHub Pages (`.github/workflows/pages.yml`, publié depuis `develop`). La démo est le viewer du playground, côté client ; la partie serveur n'y est que documentée.

- **Couches (ADR 0005)** : `src/model/` (données pures), `src/core/<composant>/` (primitives UI SDK : `viewer`, `table`, `board`, `roadmap`, `chart`, `dashboard`, `view-tabs`) et `src/react/` (adaptateur `.tsx`, `@ui-sdk/react`).
- **Interaction (ADR 0004, 0007)** : tout passe par des primitives UI SDK ; l'état de la vue est l'option contrôlée `value` de la primitive `viewer`, écrite dans l'URL par `useViewState`. Les agents pilotent l'interface par `createAgent` (`snapshot`, `act`).
- **Registry (Q11)** : 11 items, générés par `pnpm run registry` (`scripts/build-registry.mjs`) : `data-viewercn-model`, `data-viewercn-styles` (ADR 0008), `data-viewercn-react` (viewer, `useViewState`, en-tête, onglets de vues, filtre et menu « View », détail ; dépend aussi de `lucide-react`), `-table`, `-board`, `-roadmap`, `-chart`, `-dashboard` (dépend de `-chart`) et `data-viewercn` (les layouts, dépend de tous). Chaque brique copie sa primitive et son composant, et demande au CLI les composants shadcn qu'ils importent (base `ui-sdk`, ADR 0009). `pnpm run test:install` les installe dans un projet vide avec le CLI shadcn et compile.
- **Vue Chart** : un titre dit ce qui est dessiné (« Count of items by Status, grouped by Priority ») et « Configure » ouvre sous le bouton un menu, à la manière du menu « View » : Layout, X-axis, Group by, Y-axis (et son champ numérique), tri, nombre de tranches, affichage et statistiques ; seules les options du type sont proposées (Q22), chaque changement passe par `viewer.setChart` et vit dans l'URL. Le dessin est fait par ECharts (ADR 0010) : il prend la largeur disponible, avec des barres de 48 px au plus, et une infobulle au survol comme au clavier. La légende n'apparaît que pour plusieurs séries, et un clic sur elle masque la série. Quand la vue est filtrée par un repère, une étiquette à côté du titre le dit ; elle, ou un second clic sur le repère, rend le « Slice by » tel qu'il était avant. La palette par défaut (`--chart-1` à `--chart-8`) est validée pour les daltonismes en clair et en sombre ; « sans valeur » et « Other » sont gris. En plus des types de GitHub : « Heatmap » (catégories en colonnes, séries en lignes) et « Treemap » (une tuile par catégorie, découpée par série). Options : ligne de moyenne (des valeurs, ou des totaux quand on empile), zoom par curseur, aires empilées, total au centre du donut ; le menu exporte le dessin en SVG ou en PNG. Un changement anime le passage d'un dessin au suivant. Cinq autres dessins : « Sunburst » (un anneau par niveau : X-axis, Group by, puis « Then by » ; zoom au clic en option), « Sankey » (un flux d'un niveau au suivant, horizontal ou vertical), « Calendar » (une case par jour d'un champ date, un calendrier par année), « Radar » (un axe par catégorie, un polygone par série) et « Gauge » (la mesure face à un objectif, au choix une jauge par catégorie). Dans un Sunburst ou un Sankey, un clic filtre sur le champ du niveau cliqué, et le clavier atteint chaque nœud de chaque niveau : deux flèches parcourent un niveau, les deux autres changent de niveau (Haut et Bas pour les anneaux et le Sankey vertical, Gauche et Droite pour le Sankey horizontal) ; Home et End vont aux bouts du niveau. Les clés d'URL `cthird` et `ctarget` s'ajoutent sans changer le sens des autres. Deux réglages vont plus loin, repris des exemples d'ECharts. « Style » (cases cumulables, dans `cflags`) change l'apparence des repères : fond, pilule, dégradé, segments, et selon le type lissé, escalier, noms au bout des lignes, couleurs, liens droits, etc. « Variant » (un seul choix, clé `cvar`) montre les mêmes données autrement : polaire, cascade, Pareto, cumul, petits multiples, classement, stream, rose, demi-cercle, entonnoir, gaufre, bulles, totaux, arbre, chord, mois, anneaux, barres à objectif. Une variante que le type n'a pas est ignorée. Avec le style « dégradé », le tracé n'est plus animé : ECharts échoue à passer d'un dégradé de couleurs du thème à un autre. Les dates se regroupent par jour, semaine ISO, mois (par défaut), trimestre ou année (clé `cbucket`), et un filtre posé depuis le chart garde les jours du seau (`sliceValue=2026-W10`). Le layout « Burn up » montre le terminé et l'ouvert dans le temps, comme GitHub Insights, mais sans historique : il lit la date de début (`x`) et la date de clôture (`cdone`, `-` pour aucune) de chaque item, sur 2 semaines, 1 mois, 3 mois ou tout (`cperiod`) jusqu'à aujourd'hui. Il ne sait donc rien des changements de statut passés ; presser une de ses dates ne filtre pas. ECharts n'est chargé que lorsqu'un graphique s'affiche. `ChartOptionsContext` laisse le développeur modifier les options passées à ECharts. Les graphiques historiques de GitHub (axe « Time ») ne sont pas couverts.
- **Charts (Q5)** : rendu par ECharts en SVG (ADR 0010), chaque repère est une partie de la primitive `chart` (bouton, flèches, Entrée) ; appuyer sur un repère filtre la vue par cette valeur (Q15). Sur un axe de dates, coupé par mois, `sliceValue=AAAA-MM` garde tous les jours du mois (un serveur reçoit la même valeur). La part « Other », qui réunit plusieurs valeurs, efface le slice.
- **Édition** : sans `onItemChange`, les vues sont en lecture seule et ouvrir un item ouvre le détail. Avec lui, une cellule de table, une carte de board ou une barre de roadmap modifie l'item ; la valeur invalide ou refusée montre son message à l'endroit de la saisie.
- **Clavier** : la grille de la table n'a qu'un arrêt de tabulation. Sur une carte de board, Espace la prend et Entrée l'ouvre. Sur une barre de roadmap, Gauche et Droite la déplacent, Haut et Bas la changent de groupe, Entrée ou un clic l'ouvrent. Dans un dashboard en édition, Espace sur la poignée d'un bloc ou d'une section le prend, les flèches le portent, Espace le pose.
- **Vues sauvegardées** : ni la vue courante ni l'item ouvert ne sont enregistrés, ni comptés comme une modification.
- **Roadmap** : un seul conteneur à défilement. L'échelle reste en haut (mois, puis jours, semaines ou mois selon le zoom, aujourd'hui en rouge), les titres restent au début, une ligne par item ; aujourd'hui est en vue à l'ouverture et après un changement de zoom. « Truncate titles » décoché, les titres s'affichent en entier sur plusieurs lignes, dans la même colonne : la ligne grandit avec son titre, et sa barre garde sa hauteur, au milieu. Au-dessus de la frise : « Markers », « Sort » (2 champs au plus ; un champ repris s'inverse, puis se retire), « Date fields » (début et fin, ou aucun), le zoom (les cinq de Q19, GitHub n'en a que trois), « Today » et les deux flèches. Les boutons font glisser la frise (des appuis répétés s'additionnent), la première ouverture et un changement de zoom sont immédiats, et rien ne glisse si le système demande moins d'animations ; le titre d'une barre reste visible tant qu'elle l'est, et la barre atteinte par la flèche de sa ligne s'illumine un instant. Une barre hors de vue a une flèche sur sa ligne ; un item sans date a un bouton « + » (aujourd'hui), et le survol de sa ligne propose le jour pointé, un clic le pose. Les groupes sont des bandeaux repliables comme les couloirs du board ; une barre lâchée sur la ligne d'un autre groupe, ou Haut/Bas au clavier, change le champ groupé. Chaque ligne a le menu « ⋯ » (Q25). Les marqueurs tracent une ligne par jour marqué, avec un seul repère sur l'échelle quel que soit le nombre de champs : une pastille qui dit combien d'items le jour marque, dans une bande sous les dates. Le repère est un bouton : au survol il grossit, sa ligne s'allume et une carte liste les items du jour, chacun cliquable, avec une flèche qui dit s'il est plus haut ou plus bas. Cliquer un item fait défiler verticalement jusqu'à lui (après avoir déplié son groupe), illumine sa ligne ; la carte se ferme une fois la frise arrivée. Le clic sur le repère va à son item s'il n'en marque qu'un, et ouvre la carte sinon (clavier et tactile). Les repères forment une barre d'outils : un seul arrêt de tabulation, les flèches passent de l'un à l'autre, et leur nom accessible dit champ, date et items. Clés d'URL ajoutées : `markers`, `start`, `end` (`-` pour aucun), `titles=full`, `dates=1`. Seuls les jours proches de la partie visible sont dessinés, et le défilement ne redessine que l'échelle et les flèches ; les lignes ne sont pas virtualisées. Sans équivalent : « New field », « Add item », le séparateur redimensionnable.
- **Panneau « Slice by »** : il finit où finissent les layouts, au bas de la fenêtre, et ses valeurs défilent à l'intérieur, sous son titre. Sur écran étroit, placé au-dessus du layout, il est limité à 16rem.
- **Calendrier** : prop `calendar` de `DataViewer`, déclarée dans le code comme les champs (pas dans l'URL). Une entrée est une date (`YYYY-MM-DD`, ou `MM-DD` chaque année), une période (`date` + `until`) ou un jour de semaine (`weekday`, 0 = dimanche), avec un `kind` et un `label` facultatif. `holiday` et `special` sont seulement montrés ; aucune barre ne commence ni ne finit un jour `disabled` : un déplacement ou un redimensionnement passe au jour ouvert suivant dans le même sens (la barre reste en place s'il n'y en a pas), le survol d'une ligne le dit indisponible, et « + » prend le premier jour ouvert à partir d'aujourd'hui. Une barre peut enjamber ces jours. La roadmap les teinte ou les hachure, avec leur nom sur l'échelle et une liste pour les lecteurs d'écran. La règle vaut aussi pour les cellules de la table et le panneau de détail, et pour tout champ date : une date changée vers un jour `disabled` est refusée avant `onItemChange`, avec « {date} is unavailable » à l'endroit de la saisie (une date déjà là ne bloque pas le reste). Avec `onCalendarChange`, un bouton « Calendar » de la roadmap ouvre un dialogue qui liste les jours, en ajoute (type, répétition : une fois, chaque année ou chaque semaine ; nom ; date et dernier jour) et en supprime après confirmation ; l'application garde la liste (`CalendarEditor` peut aussi être placé ailleurs).
- **Actions de la vue** : quatre boutons que l'application place où elle veut. `CopyLink` copie l'URL, qui contient la vue (mais pas le dashboard). `ExportMenu` télécharge les items affichés, avec les colonnes de la vue, en CSV (UTF-8 avec marque d'ordre, libellés des choix, nombres et dates tels que stockés, texte commençant par `=`, `+`, `-` ou `@` précédé d'une apostrophe pour qu'un tableur ne l'exécute pas) ou en JSON (`id` et ces champs). `FullScreen` fait couvrir la fenêtre par le viewer et demande le plein écran ; il couvre la page plutôt que de mettre le seul viewer en plein écran, qui laisserait menus et dialogues hors champ. `DashboardMenu`, présent sur le layout dashboard, l'exporte, l'importe (un fichier sans dashboard est refusé) ou le réinitialise, après confirmation.
- **En-tête d'une vue** : trois lignes, comme GitHub Projects. 1 : `ViewHeader` (titre, icône, et les outils en enfants : ceux de l'application, et au choix ceux de l'item `data-viewercn-actions`, voir « Actions de la vue »). 2 : `ViewTabs`. 3 : `Toolbar`, soit le champ de recherche et de filtre (voir « Filtrage »), « Discard » et « Save ▾ » quand la vue ouverte a des changements non enregistrés (et pas de sauvegarde automatique), et le bouton « View », dont le menu reprend celui de GitHub : les layouts en segments, puis une ligne par option avec sa valeur et un sous-menu (« Fields » pour la table, « Column by » pour le board, « Group by », « Sort by » et son sens, « Field sum », « Slice by » ; la roadmap ajoute « Markers », « Dates », « Zoom level » et les cases « Truncate titles » et « Show date fields »). Le premier champ texte reste toujours affiché. « Show hierarchy » et « Show agent sessions », propres à GitHub, n'ont pas d'équivalent. Les contrôles sont des composants shadcn (ADR 0009).
- **Onglets (Q24)** : icône du layout et nom par onglet, onglet ouvert encadré, point bleu s'il est modifié, défilement horizontal natif des seuls onglets, « New view » après eux, hors de la zone défilante et donc toujours visible, réduit à « + » sur écran étroit (un layout ou « Duplicate view »). Chaque onglet a son menu « … », visible au survol, au focus ou quand il est ouvert, toujours visible au tactile ; il agit sur sa vue sans l'ouvrir. Seul celui de la vue ouverte est un arrêt de tabulation. « Save as new view », « Save changes » et « Discard changes » ne concernent que la vue ouverte. Comme dans la [doc « Managing your views »](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/managing-your-views), le menu « View » propose aussi « Rename view », « Duplicate view », « Save changes » (si la vue est modifiée) et « Delete view » pour la vue ouverte. Deux écarts voulus : quitter une vue modifiée et supprimer une vue demandent confirmation. Sélection et clavier sont ceux des `Tabs` d'UI SDK ; la primitive `viewStrip` les entoure pour le renommage en place (double-clic ou menu) et le réordonnement par glisser-déposer (un contrôle marqué `data-no-drag` n'en lance aucun). Au clavier, le réordonnement passe par « Move left » / « Move right ». « New view » part d'une vue vierge du layout choisi ; « Duplicate » copie ce que montre la vue (les changements non enregistrés compris si elle est ouverte), à côté d'elle. La sauvegarde automatique n'écrit que les changements faits pendant que la vue reste ouverte, jamais ce qu'apporte un lien ou un changement d'onglet. La vue par défaut se charge sans paramètre d'URL, sans ajouter d'entrée d'historique. Si la vue ouverte a des changements non enregistrés (et pas de sauvegarde automatique), changer d'onglet, créer une vue ou dupliquer une autre vue demande d'abord « Save », « Don't save » ou « Cancel » ; « Discard changes » demande confirmation. Le retour du navigateur n'est pas intercepté : les changements restent dans l'URL et l'historique, et un rechargement les garde.
- **Filtrage (Q12, Q21)** : la référence est la [doc « Filtering projects » de GitHub](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects).
  - Conditions : ET implicite ; `a,b` est un OU sur un champ ; répéter le champ exige toutes les valeurs ; `-` exclut ; `has:` et `no:` testent la présence. Un champ qui contient une liste correspond si l'une de ses valeurs correspond.
  - Un champ se nomme par sa clé ou son libellé (`blocked-by` pour « Blocked by »), sans tenir compte de la casse.
  - `champ:texte` compare la valeur entière, `*` remplace n'importe quoi ; le texte libre ne correspond qu'au début d'un mot des champs texte. Guillemets `"` ou `'`.
  - Comparaisons et plages (`>=`, `a..b`, `*..10`) ; `@today±n` en jours, ou `d`, `w`, `m`, `y` ; `updated:5days` (`last-updated:`) garde ce qui n'a pas bougé depuis 5 jours ; `@me` est la prop `me` de `DataViewer` ; `@previous`, `@current`, `@next` lisent les dates `start` et `end` des options d'un champ `select`.
  - `repo:`, `is:`, `reason:`, `type:`, `parent-issue:` n'ont rien de propre ici : ce sont des champs comme les autres, à déclarer dans `fields`.
  - Écart avec GitHub : `OR` entre champs reste permis (Q21).
  - La saisie filtre après une courte pause, sans entrée d'historique ; Entrée en crée une. Les suggestions (primitive Autocomplete d'UI SDK) portent sur le mot du curseur : champs, puis AND, OR, Exclude ; après `champ:`, « No », « Has », « Exclude » puis les valeurs (les titres avec leur id).
  - Dans la table, appuyer sur une valeur d'un champ `select` ou texte (hors titre) ajoute son filtre, appuyer de nouveau le retire. La valeur n'est pas un arrêt de tabulation : au clavier, le filtre s'écrit dans le champ.
  - Non repris : appliquer le filtre aux items créés (le paquet ne crée pas d'items) et les badges par condition de Q21 (GitHub garde du texte).
  - Le sens de `champ:texte` et du texte libre a changé : `URL_SCHEMA_VERSION` vaut 2.
- **Table sur écran étroit** : le tableau reste un tableau, comme chez GitHub. Une colonne n'est jamais plus étroite que son contenu ; quand la place manque, le tableau défile horizontalement, la première colonne (les titres, 45 % de la largeur au plus, sur plusieurs lignes) reste en place, et une cellule atteinte au clavier n'est pas cachée dessous. Une valeur de plus de 20rem est coupée. Au doigt (`pointer: coarse`), les boutons d'une cellule font 2,75rem de haut.
- **Menu de colonne** (table, comme GitHub et la [doc « table layout »](https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/customizing-the-table-layout)) : bouton « … » de chaque en-tête, ou Alt+Flèche bas. Tri croissant ou décroissant, « Filter by values » (coche les valeurs dans `q`), groupement, découpage, masquage, déplacement ; une action active porte une croix pour l'arrêter. L'en-tête montre si la colonne trie, groupe ou découpe. Le titre reste premier et ne se groupe, ne se découpe, ne se masque ni ne se déplace. « Select column » et « Field settings » n'ont pas d'équivalent (pas de sélection de cellules ; les champs viennent du code). Pas encore livrés : glisser une colonne ou une ligne, changer la valeur en glissant un item d'un groupe à l'autre, un second tri, plusieurs sommes.
- **Groupes pliables** (table) : l'en-tête d'un groupe est une cellule de la grille (les flèches l'atteignent depuis la première colonne ; les autres colonnes la sautent). Clic, Entrée ou Espace l'ouvre ou le ferme ; Flèche gauche ferme, droite ouvre ; avec Maj, tous les groupes. Le menu de la colonne groupée propose aussi « Collapse all groups » et « Expand all groups ». Les groupes fermés sont dans l'URL (`closed`, clé nouvelle : pas de changement de version) sans compter comme une modification de la vue ; changer de groupement les rouvre. Écart voulu avec GitHub : l'en-tête montre la répartition des items sur le premier autre champ à choix (barre et comptes), pour qu'un groupe fermé reste informatif.
- **Grandes tables** : le tableau prend la hauteur qui reste dans la fenêtre (16 rem au moins), ses en-têtes restent en haut, comme le nom du groupe en cours de lecture (le suivant vient le recouvrir), et seules les lignes visibles sont rendues (`createVirtualizer` d'UI SDK ; la ligne du focus reste, et le clavier atteint les lignes non rendues). Les lignes tiennent sur une ligne de texte et les colonnes ont une largeur fixée par leur type, pour que rien ne bouge au défilement. Sur le serveur, et sans JavaScript, seules les 50 premières lignes sont rendues. Par ailleurs, UI SDK (0.1.0-beta.26) revérifie toutes les pièces d'un primitif dès qu'une seule change de propriété : une cellule qui change de place est recréée au lieu de changer de numéro de ligne, et le focus la suit (`createFocusRecovery`).
- **Lignes de la table** : la première colonne (le titre) et la dernière (les actions) restent visibles au défilement horizontal. Un clic sur un titre, ou Entrée sur sa cellule, ouvre le détail dans un `sheet` shadcn ; F2 ou la frappe le renomment sur place. La dernière colonne porte un menu (`dropdown-menu`) : « Open details », puis les actions de l'application, passées à `DataViewer` par `itemActions={(item) => <DropdownMenuItem …/>}`. Les deux barres de défilement prennent les couleurs du thème. Le menu View propose les séparateurs : `Rows` (par défaut), `Columns` ou `Cells` (les deux), gardés dans l'URL par la clé `lines` et dans les vues enregistrées.
- **Board (table layout de GitHub mis à part)** : l'en-tête des colonnes reste en haut et porte le compte, la somme (« Field sum ») et un menu : « Set column limit » (la limite s'affiche « 4 / 3 » et passe en rouge quand elle est dépassée ; elle n'empêche aucun ajout) et « Hide from view ». Le bouton « + » après la dernière colonne choisit les colonnes affichées. L'ordre des colonnes se change en glissant l'en-tête, au clavier (Espace, flèches, Espace) ou par le menu (« Move left », « Move right », « Move to start », « Move to end ») ; il est gardé par la clé `order`, pour la vue seulement, et oublié quand le champ de colonnes change. Les champs des cartes se choisissent dans View (clé `card`, distincte des colonnes de la table ; par défaut les deux premiers champs non textuels). Chaque carte a le menu d'actions de l'item, au bouton ou par Maj+F10. Les swimlanes ont la même bande que les groupes de la table (nom, nombre, somme, barre de répartition), qui reste sous les noms de colonnes pendant que ses cartes défilent ; elles se replient (clé `closed`, partagée avec la table). Limites et colonnes masquées sont gardées dans `limits` et `hidden`, et oubliées quand le champ de colonnes change.
- **Slice (Q15)** : « Slice by » ouvre un panneau à gauche du layout (au-dessus sur écran étroit) avec les valeurs du champ et leur nombre d'items ; appuyer sur une valeur la montre seule, de nouveau les montre toutes ; « No value » a `sliceValue` vide dans l'URL. Item de registry `data-viewercn-slice-panel`. Pas encore livrés : descriptions des valeurs, « Show empty values » et les agrégats autres que le compte.
- **SSR / CSR** : `useViewState` reçoit `search` et `navigate` du routeur ; le serveur rend la page pour la `search` reçue et le client reprend la main (ADR 0007). Le dossier `playground/` (Next 16, App Router) expose `/ssr`, `/csr` et `/hybrid`.
- **Syntaxe de tri dans l'URL** : `sort=<champ>:<asc|desc>`, plusieurs règles séparées par une virgule.
- **Tests (ADR 0006)** : Vitest, jsdom, Testing Library ; chaque primitive a un test `mount`, `checkServer` et `createAgent`, et a passé une vérification par mutation.
- **Navigateur réel** : `pnpm run test:browser` (agent-browser) rejoue les parcours clavier et souris, mesure les contrastes, passe axe (WCAG 2.1 A et AA, et ses bonnes pratiques) sur chaque layout et vérifie que des données hostiles (`playground/app/edge`) n'élargissent pas la page, de gauche à droite comme de droite à gauche.
- **Accessibilité** : une liste d'onglets ne contient que des onglets et une carte (`option`) aucun contrôle. Le « … » d'un onglet et celui d'une carte servent au pointeur et sont cachés aux lecteurs d'écran ; au clavier, les options de la vue ouverte sont un bouton après les onglets, visible quand il a le focus, et le menu d'une carte s'ouvre par Maj+F10. Deux règles d'axe sont écartées : `heading-order` (les titres autour de la vue sont à la page) et `label-content-name-mismatch` (expérimentale : une carte est nommée par son titre, pas par tous les champs qu'elle montre).
- **Erreurs d'un serveur** : ce qui échoue le dit avec « Retry » (la vue, une colonne, un bloc, les chiffres d'un dashboard) ; un bloc « stat » en échec n'affiche aucun nombre. Une requête que la vue n'attend plus est abandonnée (`signal`), sans message.
- **Données** : un `id` est un item ; donné deux fois, la dernière valeur gagne, à la première place (`uniqueItems`), comme entre deux pages d'un serveur. Une cellule de texte ou de nombre suit la direction de sa valeur et se coupe à sa fin.
- **Reste à faire** : rendre le focus après la suppression d'une section ou d'un bloc ;  éditeur à liste pour les champs `select` dans la table.

## Le builder

La page `/builder/` du site règle le style, les couleurs, les polices, la langue, les champs et la vue de départ sur les vraies vues, puis écrit les commandes et les fichiers d'un projet. Elle n'ajoute aucune API au paquet, hors `inferFields` et les variables de style ci-dessous. Décisions : [ADR 0012](adr/0012-le-builder-du-site.md) et [0013](adr/0013-le-builder-a-la-maniere-de-shadcn.md) ; plan et journal : [`builder-plan.md`](builder-plan.md).

### Variables de style

Les layouts lisent quelques variables, toutes facultatives : sans elles, la feuille de style garde ses valeurs. Un thème les pose sur `:root`.

| Variable | Ce qu'elle change | Repli |
|---|---|---|
| `--dv-text` | taille du texte des vues | celle de l'élément |
| `--dv-gap` | espace entre en-tête, filtres et layout | 0.75rem |
| `--dv-frame-radius` | cadre de la table et de la roadmap, colonnes du board | 0, `--radius` pour les colonnes |
| `--dv-card-radius`, `--dv-card-padding`, `--dv-card-shadow` | cartes et blocs de dashboard | `--radius`, 8px 10px, aucune |
| `--dv-badge-radius`, `--dv-bar-radius` | pastilles, barres de la roadmap | 999px, 6px |
| `--dv-label-weight`, `--dv-label-transform`, `--dv-label-tracking` | en-têtes, noms de colonnes et de groupes, titres | 600, aucune, normal |
| `--dv-heading-font` | police des titres | héritée |

Le builder range les styles de shadcn (Vega à Rhea) dans `site/builder/styles.ts` : chacun n'est qu'un jeu de valeurs de réglages. Il n'y a pas d'attribut `data-dv-style`.
