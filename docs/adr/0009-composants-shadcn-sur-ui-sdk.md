# 0009 — Les contrôles sont des composants shadcn en base UI SDK

## Contexte

Les contrôles de la couche React étaient des composants UI SDK nus, habillés par `web.css` (ADR 0008). L'application cible utilise shadcn : la barre d'en-tête, les onglets et le filtre doivent suivre son thème et ses composants. Le CLI shadcn propose la base `ui-sdk`, dont les composants sont de fines enveloppes Tailwind autour de `@ui-sdk/react`.

## Décision

- La couche `src/react` importe ses contrôles de `@/components/ui/*` (button, input, input-group, badge, tabs, dropdown-menu, alert-dialog, drawer, toggle, toggle-group). Le comportement (clavier, focus, menus, agents) reste celui d'UI SDK : l'ADR 0004 tient.
- Chaque item de registry déclare en `registryDependencies` les composants shadcn qu'il importe, par leur nom. Le CLI les prend dans le style du projet. `build-registry.mjs` les déduit des imports.
- Les composants ne sont pas copiés dans l'item : ce sont ceux de l'application. Ceux du dépôt, dans `components/ui`, sont générés par `shadcn add` et ne sont ni modifiés ni comptés dans la couverture.
- `src/model` et `src/core` n'importent jamais ces composants.

## Conséquences

- Prérequis chez l'utilisateur : un projet shadcn en base UI SDK (`shadcn init --base ui-sdk`), avec l'alias `@/` (celui que les fichiers importent).
- L'exception à la règle « pas d'import qui sort de `src/` » est limitée à `@/components/ui/*`.
- L'habillage des contrôles vient du thème shadcn ; il ne reste dans `data-viewercn.css` que les layouts (ADR 0008).
- Une mise à jour d'un composant shadcn peut changer l'aspect ou l'API : `pnpm run test:install` compile contre la version publiée.
