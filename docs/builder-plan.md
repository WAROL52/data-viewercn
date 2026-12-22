# Plan : le Builder de data-viewercn

> Statut : plan de départ (2026-12-22). Ce fichier est la référence de l'agent qui réalise le chantier et de celui qui le relit. Toute décision qui s'écarte du plan est écrite ici, dans la section « Journal des décisions », avant d'être codée.

## 1. But

Une page du site GitHub Pages, `/builder/`, qui permet à un développeur de :

1. **Personnaliser toute l'interface** (thème clair et sombre, couleurs, police, arrondis, densité, palette des graphiques, dégradés et zones) et **la langue** (langue, textes remplacés, nouvelle langue).
2. **Voir l'effet en temps réel** sur la vraie interface (les vraies vues, pas une maquette).
3. **Obtenir un guide sur mesure** : le CSS, les props, la définition des champs et les **commandes** à lancer, adaptés à son cas (Next ou Vite, avec ou sans `src/`, avec ou sans Prisma, seulement les layouts voulus), et **à ce qui existe déjà** chez lui (il colle son thème actuel ; le builder ne génère que la différence).

Le builder doit exploiter au maximum ce que data-viewercn permet. Il ne doit jamais devenir une deuxième source de vérité : ce qu'il propose existe déjà dans le code et la doc, il le **lit**.

## 2. Principes (long terme, à ne pas casser)

- **Une seule description des réglages.** Chaque réglage (variable CSS, prop, clé de message) est décrit une fois dans un registre typé. Le builder, la page « Personnaliser », les tests et le guide généré en dérivent. Ajouter un réglage = une entrée dans le registre.
- **Des fonctions pures pour tout ce qui génère** (registre → CSS, props, guide, commandes). Sans React, sans DOM, testées à 100 % (ADR 0001 vaut aussi ici). L'interface n'est qu'une fine couche dessus.
- **Le builder ne duplique pas le code du paquet.** Les clés de messages viennent de `src/model/i18n.ts`, les champs et layouts du modèle, les variables de graphique de `SCALE`. Un test échoue si le registre oublie une variable CSS lue par le paquet, ou en décrit une qui n'existe plus.
- **Rien de serveur** : site statique (`output: export`), pas de base, pas de compte. L'état est dans l'adresse (comme l'état des vues) et dans le `localStorage`.
- **L'aperçu est une `iframe`** : les menus et panneaux shadcn s'ouvrent à la racine de la page ; un thème posé sur un conteneur ne les colorerait pas, et le mode sombre fuirait sur la doc.
- **Accessibilité** WCAG 2.2 AA pour le builder lui-même (clavier, focus, contrastes), et le builder **signale** les thèmes qui ne passent pas les contrastes (4,5:1 texte, 3:1 bords des contrôles).
- **Perf** : la page charge le viewer et ECharts **à la demande** ; les autres pages du site ne s'alourdissent pas (Lighthouse mobile ≥ 95 sur les pages existantes, et ≥ 90 sur le builder).
- **Français** pour tout le texte du site ; les messages d'erreur du paquet restent en anglais.
- Respect de CLAUDE.md : pnpm, `pnpm run check` avant tout commit, test-first, 100 % de couverture, ADR ou design doc mis à jour avec chaque changement de comportement. Ne pas modifier `components/ui/` à la main.

## 3. Architecture visée

```
site/
  app/builder/
    page.tsx                 # coquille : charge l'interface à la demande
    builder.tsx              # trois zones : réglages | aperçu | résultat
    preview/page.tsx         # la page de l'iframe : applique la config reçue, rend la démo
  builder/                   # tout ce qui n'est PAS de l'interface
    registry/                # le registre des réglages (une entrée = un réglage)
      theme.ts  charts.ts  density.ts  language.ts  layouts.ts  fields.ts
    generate/                # fonctions pures
      css.ts  props.ts  fields.ts  guide.ts  commands.ts  diff.ts  contrast.ts  share.ts
    state.ts                 # l'état du builder, sa sérialisation (adresse, localStorage), sa version
    *.test.ts
```

Les noms exacts peuvent changer (journal des décisions), pas la séparation : **registre → fonctions pures → interface**.

### 3.1 Le registre des réglages
Une entrée décrit : une clé, un type (couleur, longueur, texte, choix, booléen), un libellé et une aide en français, la valeur par défaut **lue dans le paquet** quand elle existe, le groupe, la cible (variable CSS, prop du viewer, message, champ), et les contraintes (par exemple « couleur de texte » qui doit contraster avec « fond »). L'interface se fabrique entièrement depuis le registre (un contrôle par type).

### 3.2 L'aperçu
- `/builder/preview/` rend le viewer de la démo. Le builder lui envoie la config par `postMessage` (avec un numéro de version du protocole) ; la page applique les variables sur `document.documentElement`, `locale` et `messages` sur le viewer, la classe sombre. Le message est validé côté aperçu (zod, déjà dépendance du site).
- Contrôles : clair / sombre, la vue (table, board, roadmap, chart, dashboard), largeur (mobile, tablette, bureau), et « ouvrir l'aperçu seul ».
- L'aperçu doit **se redessiner** après un changement de thème (les graphiques lisent le CSS au dessin).

### 3.3 Le thème de départ et « l'existant »
- Départ : les valeurs par défaut du paquet, ou un **préréglage** (neutre shadcn, GitHub, contraste élevé, sobre sombre…).
- **Importer le thème existant** : un champ où coller son `:root { … }` et son `.dark { … }` (CSS), analysé (pas de regex fragile : un petit parseur de déclarations testé, tolérant aux commentaires, `oklch`, `hsl`, `#hex`, `var()`). Le builder part de ces valeurs et **ne génère que la différence** avec elles.
- Les valeurs qu'on ne sait pas lire sont gardées telles quelles et signalées, jamais perdues.

### 3.4 Le résultat (panneau de droite ou onglets)
- **CSS** : la différence à coller, avec sa place (« à ajouter après l'import de data-viewercn.css »).
- **Props** : `locale`, `messages` (seulement les textes changés), `t` si une bibliothèque i18n est choisie.
- **Champs** : définition des champs et des couleurs d'options (`field.select`, `fields` Prisma).
- **Guide pas à pas** : ordonné, adapté (framework, `src/` ou non, Prisma ou non, gestionnaire de paquets), avec **les commandes exactes** (`pnpm dlx shadcn@latest add …` pour les seuls items nécessaires — lire `registry.json`, ne pas recopier la liste), et une étape « vérifier » finale.
- **Lien de partage** : la config entière dans l'adresse (compressée, versionnée), et un export / import JSON.
- Chaque bloc de code est **coloré avec Shiki** et a un **bouton Copier** ; chaque étape a aussi « Tout copier ».

### 3.5 Shiki
- Remplacer le composant `Code` du site (`site/app/code.tsx`) pour que **toute** la doc profite de la coloration, pas seulement le builder.
- Code statique (pages de doc) : coloré **au build** (composant serveur), zéro JS de coloration envoyé au navigateur.
- Code généré (builder) : coloré dans le navigateur avec `shiki/core` + moteur d'expressions JavaScript, **uniquement les langages utilisés** (css, tsx, ts, bash, json), thèmes clair et sombre via variables CSS, chargé à la demande ; pendant le chargement, le code s'affiche en clair (pas de saut de mise en page).
- Le bouton Copier copie le texte brut, jamais le HTML coloré. États annoncés (`aria-live`), clavier, focus visible. Lignes mises en évidence pour la différence quand c'est utile.

## 4. Tranches de livraison

Chaque tranche : test d'abord, `pnpm run check` vert, site construit, vérifiée dans un vrai navigateur (`agent-browser`), doc à jour, **un commit local propre** (voir § 6). On ne passe à la suivante que si la précédente est verte.

### Tranche 0 : fondations
- ADR (« Le builder du site ») : décisions du § 2, choix du dossier des fonctions pures et de la façon dont elles sont testées avec la couverture à 100 % (nouveau projet Vitest `site`, ou autre ; **décider** après avoir lu `vitest.config.ts` et le CI, et le consigner).
- Remplacer `Code` par une version **Shiki** (voir 3.5) avec tests et vérification navigateur. Toutes les pages existantes en profitent.
- Registre des réglages + test de **cohérence avec le paquet** (chaque variable CSS lue par `src/` est au registre et inversement ; chaque clé de message du registre existe dans `i18n.ts`).

### Tranche 1 : thème et langue, aperçu en direct, export
- Page `/builder/`, entrée `Builder` dans le menu, lien depuis « Personnaliser ».
- Réglages du thème (clair et sombre séparés), police, arrondis, densité (`--dv-row-height`, `--dv-head-height`), palette des graphiques, dégradés et zones.
- Langue : choix `en`/`fr`/autre, éditeur de textes (recherche dans les ~700 clés, n'exporte que les modifiées), ajout d'une langue.
- Aperçu `iframe` en direct (§ 3.2), contrôles clair/sombre, vue, largeur.
- Résultat : CSS et props, colorés Shiki, boutons Copier.
- Contrôle des contrastes en direct (`contrast.ts` pur) avec avertissements lisibles.

### Tranche 2 : guide sur mesure et import de l'existant
- Questionnaire court (framework, `src/`, Prisma, gestionnaire de paquets, layouts voulus, langue).
- Guide pas à pas généré + commandes exactes, dérivés de `registry.json` et des docs d'installation (pas de liste recopiée).
- Import du thème existant (§ 3.3) et génération de la différence.
- Test de bout en bout : pour chaque combinaison supportée, le guide généré est cohérent avec `pnpm run test:install` (au minimum : un test qui vérifie que chaque item cité existe dans `registry.json`).

### Tranche 3 : layouts, champs et données
- Choix des layouts à inclure et de leur configuration de départ (colonnes, regroupement, variante de graphique).
- Éditeur des champs (type, libellé, couleurs des options) ; coller un JSON d'exemple pour en déduire des champs (`inferFields` du paquet si présent, sinon à créer **dans le paquet** et testé là).
- Génération de `fields.ts` et, avec Prisma, de l'option `fields` de la source.

### Tranche 4 : préréglages, partage, finitions
- Préréglages livrés (données dans le registre, pas dans l'interface), lien de partage versionné, export / import JSON, annuler / rétablir, réinitialiser.
- Passage accessibilité (clavier complet, annonces, contrastes du builder) et performance (Lighthouse CI : ajouter la page au workflow s'il le permet).
- Passe finale de documentation : page « Personnaliser » renvoie vers le builder, README, design doc, GLOSSARY (vocabulaire : « builder », « préréglage », « réglage »).

## 5. Critères de réussite

- Un développeur ouvre `/builder/`, change la couleur primaire, passe en sombre, change la langue : l'aperçu suit **sans recharger**, sur les cinq layouts.
- Il colle son `:root` shadcn existant : le CSS généré ne contient que ce qui diffère.
- Il choisit Next + Prisma sans `src/` : les commandes et chemins du guide sont exacts, vérifiés par un test.
- Ajouter un réglage au paquet (une variable CSS) fait **échouer un test** tant qu'il n'est pas au registre.
- `pnpm run check` vert, 100 % de couverture ; `site:build` vert ; `test:browser` vert ; Lighthouse des pages existantes inchangé.
- Aucun contenu du projet privé de l'auteur dans les exemples ou les préréglages.

## 6. Méthode de travail de l'agent

- Branche `feat/builder`, créée depuis la branche courante `docs/theming` (qui contient le travail de personnalisation non commité, nécessaire au builder).
- **Un commit local par tranche, une fois `pnpm run check` vert.** Message en français ou anglais cohérent avec l'historique, terminé par la ligne de co-auteur demandée par l'environnement. **Ne jamais pousser, ne jamais ouvrir de PR, ne jamais merger** : l'utilisateur décide, via l'agent principal.
- Ne rien commiter de `HANDOFF.md` (`git add -A -- . ':!HANDOFF.md'`).
- Avant chaque tranche : relire ce plan, CLAUDE.md, `site/AGENTS.md`, `GLOSSARY.md`, les ADR utiles. Écrire les tests d'abord. Après : mutation rapide (casser, voir échouer, restaurer) sur les fonctions pures.
- Vérifier dans un vrai navigateur avec `agent-browser`, port du site 47235 (ne pas toucher aux ports 3000/3001, ni au `next-server` du projet HIVELAB). Ne stopper que les processus lancés par l'agent.
- Rendre compte à l'agent principal à la fin de chaque tranche : ce qui est fait, ce qui a été vérifié (commandes et résultats), les décisions prises, ce qui reste.
- Une décision structurante non prévue ici : l'écrire dans le journal ci-dessous **avant** de la coder.
- Si quelque chose bloque ou semble être un bug d'UI SDK : contourner et le signaler, ne rien déposer en ligne.

## 7. Risques

- **Dérive entre builder et paquet** : traitée par le registre unique et ses tests de cohérence.
- **Poids de la page** (viewer + ECharts + Shiki) : chargement à la demande, langages Shiki limités.
- **Analyse du CSS collé** : rester sur un sous-ensemble (déclarations de variables), signaler le reste.
- **Aperçu qui ne se redessine pas** (graphiques) : message explicite de l'aperçu pour redessiner, testé.
- **Portée** : tranches indépendantes, chacune livrable seule.

## 8. Journal des décisions

- 2026-12-22 — Le travail de personnalisation non commité de `docs/theming` a son propre commit sur `feat/builder`, avant la tranche 0 : la tranche reste relisible et ce travail peut être repris seul.
- 2026-12-22 — Dossiers : `site/lib/` (utilitaires purs : couleurs, coloration), `site/builder/` (domaine pur), `site/ui/` (composants testés), `site/app/` (routes et contenu, hors couverture). Voir l'ADR 0012.
- 2026-12-22 — Shiki est figé en 4.6.1 : 4.8.x, publiée le jour même, aurait demandé des exceptions à `minimumReleaseAge` de pnpm.
- 2026-12-22 — Le commentaire du thème `github-light-default` est remplacé par le gris discret de GitHub, pour tenir 4,5:1.
- 2026-12-22 — Le thème de départ est le neutre de shadcn (valeurs du registre officiel). Ses bords de champ et son anneau de focus passent sous 3:1 : le builder le signalera plutôt que de maquiller le point de départ.
- 2026-12-22 — La palette par défaut des graphiques est celle du paquet, pas les gris `--chart-1..5` du neutre shadcn. Un thème shadcn qui définit ces variables remplace la palette : le guide doit le dire.
- 2026-12-22 — `--card` n'est pas un réglage : rien de data-viewercn ne la lit (le test de cohérence l'a montré). Un thème collé la garde telle quelle.
- 2026-12-22 — Tranche 1. Une variable de thème changée dans un seul mode est écrite dans les deux : un `:root` ajouté après le thème l'emporte aussi sur son `.dark`.
- 2026-12-22 — Toute valeur passe par `isSafeValue` : elle entre dans une feuille de style et viendra un jour d'un lien partagé. Elle reste dans sa déclaration et ne charge rien.
- 2026-12-22 — L'aperçu reçoit le CSS tout fait plutôt que les réglages : une seule fonction génère ce qu'on voit et ce qu'on copie. La vue, le mode et la largeur ne sont pas des réglages : ils ne sortent jamais dans le résultat.
- 2026-12-22 — Le `dark:` de Tailwind, sur le site, suit le système sauf si la racine porte `.light` ou `.dark` (l'aperçu).
- 2026-12-22 — Les polices proposées sont celles du système : le site ne charge aucune police externe.
- 2026-12-22 — Tranche 2. Le CSS collé est gardé tel quel dans l'état (`theme`) ; le point de départ s'en déduit (`baseOf`), avec la cascade : ce que `.dark` ne dit pas vient de `:root`. Une modification que le thème collé contient déjà disparaît.
- 2026-12-22 — Une valeur collée que le builder ne sait pas lire comme couleur est gardée et signalée, sans contraste calculé. Une valeur qu'on ne peut pas remettre dans une feuille de style (`url()`, accolades) est refusée et nommée. Les règles hors sujet sont listées.
- 2026-12-22 — Les items à installer se déduisent de `registry.json` : `data-viewercn` si les cinq layouts sont voulus, sinon le plus petit ensemble qui les apporte, plus la feuille de style. Le menu « Vue » propose toujours les cinq layouts : le guide le dit.
- 2026-12-22 — Le code écrit pour les réponses par défaut est, à la lettre, celui de `site/examples` (test). Toutes les autres combinaisons sont compilées par `tsc` contre le paquet (test), et n'importent que des fichiers livrés par les items nommés.
- 2026-12-22 — Le mode sombre (`.dark` ou préférence du système) est une réponse sur le projet : il vaut pour le CSS seul et pour le guide.
- 2026-12-22 — « Tout copier » donne du Markdown (titres, explications, blocs), par étape à plusieurs blocs et pour le guide entier : commandes et fichiers ne se collent pas au même endroit.
- 2026-12-22 — Tranche 3. La configuration de départ ne refait pas les menus du viewer : on règle l'aperçu avec les siens, puis « Partir de cette vue » garde les paramètres d'URL. Toutes les options du paquet sont ainsi disponibles, sans interface à maintenir.
- 2026-12-22 — La vue de départ n'ajoute rien au paquet : le code généré l'écrit dans l'adresse quand la visite n'en demande aucune (`router.replace`, ou l'adaptateur d'URL avant le premier rendu). Une vue par défaut enregistrée par le lecteur l'emporte.
- 2026-12-22 — `inferFields` est ajouté au paquet (`model/fields`), à côté de `fieldsFromSchema`.
- 2026-12-22 — Les lignes d'exemple restent dans le navigateur : elles nourrissent l'aperçu et ne sortent dans aucun résultat. Le lien de partage ne les emportera pas.
- 2026-12-22 — Les couleurs des choix passent par la pipette seulement : un texte à moitié saisi serait refusé par le filtre des valeurs à chaque frappe.
- 2026-12-22 — Tranche 4. Les préréglages (trois accents, contraste renforcé, compact, aéré) sont des données du registre, appliqués par-dessus les réglages ; un test interdit qu'ils créent un contraste insuffisant.
- 2026-12-22 — Le lien de partage est après le `#` (jamais envoyé à un serveur), compressé avec `CompressionStream`, borné à la lecture, sans les lignes d'exemple. Le fichier JSON, sauvegarde personnelle, les garde, et l'interface le dit.
- 2026-12-22 — Annuler / rétablir : seule une suite de changements d'une même valeur en moins de 700 ms compte pour un pas. « Tout réinitialiser » revient à l'état de départ complet, et s'annule.
- 2026-12-22 — Performance du builder : l'aperçu n'est chargé qu'à l'approche de l'écran, les groupes de réglages fermés ne sont dessinés qu'à l'ouverture, et la page statique porte un texte d'attente. Ce dernier avance le premier contenu, pas le moment où la page répond.

## 9. Tranche 5 : le builder à la manière de shadcn (2026-12-22)

### Constats sur `ui.shadcn.com/create`

Sources : deux captures fournies, la CLI installée (`shadcn@4.24.1`, licence MIT, module `shadcn/preset`) et le registry public (`/init?…`, `/r/styles/ui-sdk-<style>/*.json`).

- **Interface** : une barre étroite de rangées-sélecteurs (libellé, valeur, pastille) avec menus à coche ; en bas, le code de preset, « Open Preset », « Shuffle » et « Get Code » ; l'aperçu prend le reste.
- **Code de preset** : une lettre de version (`a`, `b`) puis les indices des choix, en champ de bits, écrits en base 62. Il porte style, couleur de base, thème, graphiques, icônes, polices, rayon et menus, rien d'autre.
- **Get Code** : la commande `shadcn init --preset <code>` (avec la base de composants), qui écrit les composants et les variables CSS dans le projet.
- **Palettes** : la couleur de base donne tous les jetons ; un thème n'en remplace que quelques-uns (`primary`, `secondary`, `chart-*`, `sidebar-primary`). Huit bases (Neutral, Stone, Zinc, Gray, Mauve, Olive, Mist, Taupe ; pas de Slate) et les thèmes colorés.
- **Rayons** : par défaut 0.625rem, aucun 0, petit 0.45rem, moyen 0.625rem, grand 0.875rem.
- **Styles** : ils changent les classes des composants, pas les variables CSS.

| Style | Coins | Contrôle | Texte | Champs | Caractère |
|---|---|---|---|---|---|
| Vega | moyens | 36 px | 14 px | contour, ombre fine | le shadcn classique |
| Nova | grands | 32 px | 14 px | contour | compact |
| Maia | pilule | 36 px | 14 px | fond léger | doux, aéré |
| Lyra | nuls | 32 px | 12 px | contour | carré, police mono |
| Mira | moyens | 28 px | 12 px | fond léger | dense |
| Luma | très grands | 36 px | 14 px | pleins, sans bord | ombres larges |
| Sera | nuls | 40 px | 12 px, capitales espacées | soulignés | éditorial, titres à empattements |
| Rhea | très grands | 32 px | 14 px | pleins, sans bord | rond et compact |

### Décisions

- **Un style est une donnée**, pas du code : des valeurs de réglages (`--radius`, l'unité d'espacement et la taille de texte de Tailwind posées sur le viewer, l'ombre des cartes, la casse et le poids des libellés, la police des titres). Le paquet gagne quelques variables publiques `--dv-*` ; pas d'attribut `data-dv-style`, pour que chaque valeur reste réglable seule.
- **Les composants shadcn appartiennent au projet.** L'aperçu les approche avec une feuille de style à lui, tirée des mêmes données ; le guide donne la commande `shadcn init --preset` qui installe les vrais.
- **Les codes de preset de shadcn sont acceptés** par « Open Preset » : ils règlent les sélecteurs correspondants.
- **Notre code** commence par `d` (jamais confondu avec `a` et `b`). Court tant que seuls les sélecteurs sont touchés ; le reste de la configuration (textes, champs, CSS collé, valeurs à la main) le suit, compressé. Tout mettre dans sept caractères n'est pas possible.
- **Icon Library sautée** : les vues importent `lucide-react` ; changer de bibliothèque ne changerait rien à ce qu'on voit. « Menu color » et « Menu accent » aussi : ils ne touchent que les composants du projet.
- **Palettes copiées comme données** depuis le registry public (des valeurs de couleur, sous licence MIT), par un script qui les rafraîchit.
- **Ordre des couches** : valeur à la main, puis choix des sélecteurs, puis CSS du projet, puis défaut du paquet.
- **Découpage** : 5a variables de style du paquet et données des styles ; 5b sélecteurs, palettes, code de preset, tirage ; 5c nouvelle interface, polices, guide, docs. 5a et 5b partent dans un même commit : la couche des choix et les variables touchent les mêmes fichiers.

### Décisions prises en construisant

- **Nova est le paquet tel quel** : le choisir n'écrit rien.
- **Thème « de la base »** : sans couleur de thème, la rangée affiche la couleur de base, comme shadcn. Graphiques sans choix : la palette à huit séries du paquet ; avec une couleur shadcn (cinq nuances), les séries 6 à 8 sont des mélanges.
- **Panneaux à la place de la barre** plutôt qu'en volet modal : on règle en voyant l'aperçu.
- **Annuler et rétablir restent visibles**, le reste (préréglages, lien, fichier, réinitialiser) est dans « Menu ».
- **Tirage** : thème et base libres, graphiques assortis au thème ou par défaut, police et titres laissés aux styles qui ont les leurs (Lyra, Sera, Maia).
- **Commande shadcn** : `init -p <code>` pour un projet à préparer, `apply <code>` pour un projet déjà sur UI SDK dont le style change.
- **Cellules de la table** : ce sont des boutons ; l'approximation des styles les exclut, pour ne pas mettre les données en capitales.
- **Aperçu à la demande sur petit écran** (mesure dans le compte rendu).
