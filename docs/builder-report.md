# Builder : comptes rendus par tranche

## Tranche 0 : fondations (2026-12-22)

**Fait**

- ADR 0012 « Le builder du site » ; journal des décisions du plan ; CLAUDE.md et GLOSSARY mis à jour.
- Coloration Shiki de tout le code du site, à la construction (`site/lib/highlight.ts`, `site/ui/code.tsx`, `code-block.tsx`), thèmes clair et sombre, bouton Copier avec échec annoncé.
- `site/lib/color.ts` : lecture des couleurs CSS (hex, rgb, hsl, oklch) et contraste WCAG.
- Registre des réglages (`site/builder/registry/`) : couleurs du thème, arrondis, police, 9 hauteurs, palette, dégradés et zones, familles de messages. Test de cohérence avec le paquet.
- Commit séparé, avant la tranche, pour le travail de personnalisation qui était en cours sur `docs/theming`.

**Vérifications**

- `pnpm run check` : vert, 73 fichiers, 992 tests, couverture 100 % (6 avertissements Biome CSS, présents avant le chantier).
- `pnpm run site:build` : vert, pages toutes statiques ; aucun chunk client ne contient le coloriseur.
- `pnpm run registry` : `registry.json` inchangé.
- Navigateur (`agent-browser`, page Personnaliser) : couleurs en clair et en sombre, bouton « Copier » → « Copié ».
- Mutation : une variable ajoutée et une hauteur changée dans `data-viewercn.css` font échouer deux tests de cohérence.

**Décisions** : voir le journal du plan. À relever : le neutre shadcn ne passe pas 3:1 sur ses bords de champ et son anneau de focus ; ses `--chart-1..5` gris remplacent la palette de data-viewercn.

**Reste** : tranches 1 à 4.

## Tranche 1 : thème, langue, aperçu en direct, export (2026-12-22)

**Fait**

- Page `/builder/` (entrée de menu, lien depuis « Personnaliser ») : 45 réglages en clair et en sombre, avec pipette, curseur, liste de polices et remise à la valeur de départ.
- Langue : `en`, `fr` ou tout code BCP 47 ; recherche dans les textes (clé, texte, modification), famille, « modifiés seulement ».
- Aperçu en `iframe` (`/builder/preview/`) sur les cinq vues, clair et sombre, trois largeurs, ou seul dans un onglet.
- Résultat : CSS et props colorés, à copier ; mode sombre par classe `.dark` ou préférence du système.
- Contrastes WCAG vérifiés en direct, à côté du réglage et en total.
- État gardé dans le navigateur, relu par `restore` (inconnu et dangereux écartés).

**Vérifications**

- `pnpm run check` : vert, 83 fichiers, 1054 tests, couverture 100 %. `pnpm run site:build` : vert, 12 pages statiques.
- Navigateur : couleur principale et fond changés en direct (graphiques compris), sombre, français, texte remplacé, board, dashboard, roadmap en largeur mobile, page à 390 px sans débordement.
- Trouvé au navigateur puis couvert par un test : l'aperçu écrivait l'adresse pendant le rendu (avertissement React).
- Mutations sur la génération CSS, le filtre des valeurs, l'état, les contrastes et l'origine des messages : chacune fait échouer des tests.

**Reste** : tranches 2 à 4. Le lien de partage et l'export JSON sont à la tranche 4.

## Tranche 2 : guide sur mesure et import d'un thème (2026-12-22)

**Fait**

- Onglet « Projet » : framework, `src/`, gestionnaire, shadcn, données, layouts, ajouts, bibliothèque de traduction, et collage de la feuille de style existante.
- Onglet « Guide » : étapes numérotées (shadcn, Prisma, installation, feuille de style, thème, champs, vue, lint, vérification), chemins et commandes exacts, « Copier » par bloc, « Tout copier » en Markdown.
- Le builder part du thème collé et n'écrit que la différence.

**Vérifications**

- `pnpm run check` et `pnpm run site:build` : verts, couverture 100 %. `registry.json` inchangé.
- Le code généré est compilé pour toutes les combinaisons ; une prop renommée exprès dans le générateur fait échouer ce test.
- Navigateur : thème collé repris par l'aperçu, guide avec et sans Prisma, page à 390 px sans débordement, aucune erreur.
- Mutations sur le lecteur de CSS, la cascade, le choix des items, le guide et les fichiers serveur : chacune fait échouer des tests.

**Non vérifié** : le guide n'a pas été suivi à la main dans un projet vide (la compilation se fait dans ce dépôt).

**Reste** : tranches 3 et 4.

## Tranche 3 : champs, données et vue de départ (2026-12-22)

**Fait**

- Onglet « Données » : champs (nom, type, libellé, modifiable, ordre), choix avec couleurs, déduction depuis un extrait JSON.
- L'aperçu montre ces champs avec les lignes collées, ou des lignes fabriquées.
- « Partir de cette vue » : la configuration réglée dans l'aperçu devient la vue d'arrivée du code généré.
- `fields.ts`, le schéma Prisma, ses surcharges et la route d'écriture suivent ces champs.
- Paquet : `inferFields`.

**Vérifications**

- `pnpm run check` : vert, couverture 100 %. `pnpm run site:build` : vert. `pnpm run test:install` : réussi.
- Le code du guide, pour des champs aux noms difficiles et une vue de départ, compile avec `tsc` (Next et Vite, avec et sans Prisma).
- Navigateur : champs déduits, board, roadmap et graphique sur les lignes collées, vue reprise puis écrite dans le guide, aucune ligne d'exemple dans le résultat, 390 px sans débordement.
- Mutations sur l'inférence, la lecture des données, la vue de départ, l'aperçu et le composant généré : chacune fait échouer des tests.

**Reste** : tranche 4.

## Tranche 4 : préréglages, partage, finitions (2026-12-22)

**Fait**

- Préréglages, annuler / rétablir (boutons et clavier), lien de partage, export et import JSON, réinitialisation.
- Accessibilité : contraste des onglets inactifs corrigé, annonces des actions.
- Performance : aperçu différé, réglages dessinés à l'ouverture, texte d'attente dans la page statique.
- Le script Lighthouse mesure aussi `/builder/` (un tiret quand la branche de base n'a pas la page) ; le workflow n'a pas à changer.
- README, GLOSSARY, ADR 0012, design.

**Vérifications**

- `pnpm run check`, `pnpm run site:build`, `pnpm run test:browser` : verts. `pnpm run test:install` : réussi (tranche 3, dernier changement du paquet).
- Lighthouse mobile, médiane de 3, avant (3b5e57b) et après : table 86 → 87, board 85 → 85, roadmap 88 → 88, chart 83 → 85, dashboard 76 → 76. Builder : performance 95, accessibilité 100.
- Navigateur : préréglage, lien copié puis ouvert, annulation, ordre du clavier, aperçu différé sur petit écran, thème sombre.

**Limites**

- Les pages de démo sont sous les 95 visés par le plan sur cette machine, avant comme après ce chantier.
- Lighthouse n'a pas tourné sur ordinateur, ni en CI.

## Tranche 5 : le builder à la manière de shadcn (2026-12-22)

**Fait**
- Barre de sélecteurs (Style, Couleur de base, Thème, Graphiques, Titres, Police, Arrondis), panneaux pour les réglages fins, la langue, les champs et le projet, « Get Code » en volet, tiroir sur petit écran.
- Les huit styles (Vega, Nova, Maia, Lyra, Mira, Luma, Sera, Rhea), portés par douze variables `--dv-*` facultatives du paquet ; palettes shadcn, 26 polices, tirage aléatoire.
- Code de preset (`--preset`, ouvrir, lien `#p=`), codes shadcn lus et écrits ; le guide donne la commande shadcn du style et le chargement des polices.
- Fonctions précédentes conservées : guide, Shiki et Copier, import du thème, champs, annuler et rétablir, préréglages, lien, export et import.

**Commits** : 2ce7772 (variables, données, codes) puis celui de l'interface. Rien n'est poussé.

**Vérifications**
- `pnpm run check` : 1231 tests, couverture 100 % (6 avertissements Biome antérieurs).
- `pnpm run site:build`, `pnpm run test:browser`, `pnpm run test:install` : réussis. Les deux derniers ont tourné avant le report de l'aperçu, qui ne touche que `site/`.
- Mutations : neuf comportements cassés volontairement ; huit détectés d'emblée, le neuvième (focus du titre d'un panneau) a demandé une assertion plus stricte.
- Navigateur : styles, menus, dialogue, volet, panneaux, mode sombre, 390 px, clavier sur le sélecteur de style, polices chargées dans l'aperçu.
- Lighthouse mobile du builder, 5 passes alternées : avant 94, 94, 95, 91, 93 ; après 91, 92, 91, 90, 93. Accessibilité 100. Une première version tombait à 72 : l'aperçu, remonté en haut de page, se chargeait d'emblée. Sur petit écran il attend maintenant un premier geste (bouton « Afficher l'aperçu »).
- La machine était chargée par d'autres travaux : un passage de `scripts/lighthouse.mjs` y donnait 70. Ce chiffre ne vaut qu'en comparaison dans les mêmes conditions.

**Limites**
- L'aperçu approche les composants shadcn d'un style, il ne les reproduit pas.
- Pas d'« Icon Library » ni de réglages de menu : sans effet sur les vues.
- Performance mobile marginale au-dessus de 90 (une passe à 90).

**Reste** : push et PR, sur accord de l'utilisateur.
