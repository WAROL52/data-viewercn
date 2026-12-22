# 0012 — Le builder du site

## Contexte

Personnaliser data-viewercn demande de connaître ses variables CSS, ses clés de message et ses props. La page « Personnaliser » les décrit en prose ; rien ne la garde à jour, et elle ne part pas de ce que l'application a déjà. Le plan du chantier est dans `../builder-plan.md`.

## Décision

Le site GitHub Pages reçoit une page `/builder/` : réglages, aperçu en direct sur les vraies vues, et un guide sur mesure (CSS, props, champs, commandes).

- **Un registre des réglages** (`site/builder/registry/`) décrit chaque réglage une fois. Ses valeurs par défaut sont celles du paquet, importées quand il les exporte, sinon vérifiées par un test. Un test de cohérence échoue quand le paquet lit une variable CSS que le registre ignore, ou quand le registre en décrit une qui n'est plus lue.
- **Des fonctions pures** génèrent tout (`site/builder/`, `site/lib/`) : ni React ni DOM (Biome le vérifie). Les composants qui ont un comportement sont dans `site/ui/`. `site/app/` ne contient que les routes et leur contenu.
- **Tests** : deux projets Vitest, `site` (node) et `site-ui` (jsdom), et la couverture à 100 % (ADR 0001, 0006) comprend `site/{lib,builder,ui}`. Les pages de `site/app/` sont vérifiées par la construction du site et dans un navigateur. `tsconfig.site.json` les type avec `pnpm run check`.
- **Site statique** : pas de serveur, pas de compte. L'état est dans le `localStorage`. Il se partage par un lien (compressé, après le `#`, que le navigateur n'envoie à personne) ou un fichier JSON, tous deux versionnés (`STATE_VERSION`) et relus comme une saisie inconnue. Le lien n'emporte jamais les lignes d'exemple.
- **L'aperçu est une `iframe`** : les menus shadcn s'ouvrent à la racine du document, et un thème posé sur un conteneur ne les colorerait pas.
- **Le code est coloré par Shiki** : à la construction pour les pages de doc (aucun coloriseur envoyé au navigateur), chargé à la demande dans le builder. Moteur d'expressions JavaScript, cinq langages. Les deux thèmes sont des variables CSS, et un test tient leurs couleurs à 4,5:1.

## Conséquences

- Ajouter un réglage au paquet impose de le décrire : c'est le prix d'un builder qui ne dérive pas.
- `pnpm run check` couvre désormais une partie du site.
- Le site dépend de Shiki, hors du paquet : rien ne change chez l'utilisateur.
