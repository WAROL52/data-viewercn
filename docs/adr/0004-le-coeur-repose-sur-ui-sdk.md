# 0004 — Le cœur de l'interaction repose sur @ui-sdk/core

## Contexte

Le cœur actuel (état, moteur, modèles) est pur, mais l'interaction (clavier, focus, ARIA, glisser-déposer) était écrite à la main dans l'adaptateur React. UI SDK (`@ui-sdk/core`, Apache-2.0, en bêta) fournit ces comportements sans framework, et un pont `createAgent` qui laisse un agent lire et piloter les composants.

## Décision

- Chaque vue devient une **primitive** (`definePrimitive`) dans `src/core/`, écrite à partir des comportements d'UI SDK (`createSpans`, `createTransfer`, `createReorder`, `createGridFocus`, `createSelection`, ...). Elle déclare ses actions pour les agents (`agent: { actions }`).
- Les modèles de données existants (`fields`, `query`, `state`, `engine`, `chart`, `board`, `roadmap`, `dashboard`, `store`, `i18n`) ne changent pas : ils deviennent le contenu des `api` des primitives.
- Les adaptateurs ne font que rendre (`createParts`) : pas de gestion de touches, de focus ni d'ARIA.
- Dépendance assumée sur une version exacte (`0.1.0-beta.26`) tant qu'UI SDK est en bêta ; on suit ses mises à jour. Chaque item de registry concerné déclare `dependencies: ["@ui-sdk/core@<version>"]`.
- `@ui-sdk/core` est la seule dépendance permise du cœur. Il reste sans React, sans routeur et sans lib de validation.

## Preuve (essai sur la roadmap)

`src/core/roadmap-primitive.ts` : barres sur pistes, déplacées et redimensionnées au clavier ou au pointeur, avec l'action d'agent `setDates`. Les tests utilisent `@ui-sdk/core/testing` (`mount`, `checkServer`, `checkDirection`) sous `node --test` avec jsdom (`src/core/ui-env.test.ts`), plus un appel `createAgent().act()` dont le changement porte `source: "agent"`. Trois mutations volontaires (clavier, `setDates`, liste d'actions) font échouer les tests. L'item de registry s'installe et compile.

## Conséquences

- Remplace en partie l'ADR 0002 (adaptateur en `createElement` écrit à la main) et l'ADR 0003 (le rendu SVG du chart reste valable : UI SDK n'a pas de chart).
- Les primitives lisent leurs options dans l'état (`state` + `sync`), pas dans `attrs` : `checkServer` l'exige.
- `rerenderOf` n'est pas public : les changements d'options en cours de vie se testent via l'adaptateur.
- Chaque interface a un test d'agent (étiquettes uniques, actions listées, `data-agent-confirm` sur les actions destructrices).
