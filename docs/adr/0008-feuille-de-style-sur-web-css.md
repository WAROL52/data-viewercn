# 0008 — La feuille de style repose sur `web.css` d'UI SDK

**Amendé par l'ADR 0009** : la feuille n'importe plus `web.css`, ne couvre que les layouts et reprend les tokens shadcn (`--background`, `--border`...).

## Contexte

Les composants UI SDK ne portent aucun style. Sans feuille de référence, les vues étaient illisibles (barres de roadmap de hauteur nulle, état coché invisible). UI SDK livre `@ui-sdk/core/web.css`, un habillage optionnel de tous ses composants, réglable par des tokens `--ui-*`.

## Décision

- `src/react/data-viewercn.css` importe `layer.css` puis `web.css` (dans la couche `components`), et n'habille que ce que data-viewercn livre : ses primitives (`table`, `board`, `roadmap`, `chart`, `dashboard`) et ses conteneurs.
- Couleurs et polices viennent des tokens `--ui-*` : un thème se change à un seul endroit.
- Un item de registry, `data-viewercn-styles`, dont dépend `data-viewercn`. L'application l'importe dans sa feuille globale, après Tailwind le cas échéant.
- Les primitives publient ce que le CSS ne peut pas calculer en variables (`--dv-cols`, `--dv-lanes`, `--dv-span`, `--dv-color`).
- `pnpm run test:browser` mesure les contrastes tels que peints, en clair et en sombre : texte 4.5:1, bords des contrôles et repères de chart 3:1.

## Conséquences

- L'habillage par défaut suit celui d'UI SDK (neutres proches de shadcn). Reprendre les tokens shadcn d'une application reste à faire côté application, en affectant les `--ui-*`.
- `web.css` évolue avec UI SDK, dont la version est figée (ADR 0004).
