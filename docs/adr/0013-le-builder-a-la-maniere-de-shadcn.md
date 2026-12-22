# 0013 — Le builder à la manière de shadcn

Complète l'[ADR 0012](0012-le-builder-du-site.md).

## Contexte

Le builder empilait réglages, aperçu et résultat : utile, mais on cherchait quoi faire. `ui.shadcn.com/create` tient les choix dans une barre de sélecteurs, laisse la place à l'aperçu et résume tout en un code. Les styles de shadcn (Vega à Rhea) changent les classes des composants, pas les variables CSS.

## Décision

- **Interface** : une barre de rangées-sélecteurs (menus à choix unique), les réglages longs dans des panneaux qui prennent sa place (l'aperçu reste visible), « Get Code » dans un volet, et un tiroir sur petit écran.
- **Un style est un jeu de valeurs** (`site/builder/styles.ts`) de réglages du paquet, dont douze variables `--dv-*` facultatives. Pas d'attribut `data-dv-style` : chaque valeur reste réglable seule, et un projet n'a rien de plus à poser que du CSS.
- **Les composants shadcn appartiennent au projet.** L'aperçu les approche (`controls.ts`) ; le guide donne la commande shadcn qui installe les vrais.
- **Trois couches**, de la plus faible à la plus forte : ce que l'application a (défauts du paquet, puis son CSS collé), les choix des sélecteurs, les valeurs à la main. Choisir dans un sélecteur retire les valeurs à la main qu'il recouvre, sinon le choix resterait sans effet visible.
- **Code de preset** : `d`, les sélecteurs en base 62, puis après un point le reste de la configuration, compressé. Les places des options sont figées (`CODE_TABLES`) : une option nouvelle va à la fin. Les codes `a…` et `b…` de shadcn sont lus et écrits, vérifiés contre `shadcn/preset`. Un code court change l'apparence et garde langue, champs et projet. Les liens sont `#p=<code>` ; les anciens `#s=` s'ouvrent encore.
- **Données de tiers** : les palettes viennent du registry public de shadcn/ui (MIT), copiées par `scripts/palettes.mjs` ; les polices sont servies par le site depuis Fontsource (licences libres). Aucun code de shadcn n'est recopié.

## Conséquences

- L'aperçu des composants shadcn est une approximation : couleurs, rayons, hauteurs et casse, pas chaque détail d'un style.
- « Icon Library », « Menu color » et « Menu accent » n'existent pas : ils ne changeraient rien aux vues.
- Vingt-six paquets de polices en dépendances de développement du site.
- Sur petit écran, l'aperçu attend un premier geste : chargé d'emblée, il coûtait une vingtaine de points de performance Lighthouse.
