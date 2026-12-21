# 0004 — data-viewercn est construit sur UI SDK

## Contexte

La première version écrivait à la main l'interaction (clavier, focus, ARIA, glisser-déposer) dans un adaptateur React. UI SDK (`@ui-sdk/core`, Apache-2.0, bêta) fournit ces comportements sans framework, des composants prêts à l'emploi (Tabs, Menu, Select, Combobox, Drawer, AlertDialog...), un kit de test et un pont `createAgent` qui laisse un agent lire et piloter l'interface. Le projet vise la durée : peu de code maison, des conventions partagées avec une bibliothèque maintenue.

## Décision

1. **On s'adapte à UI SDK, jamais l'inverse.** Avant d'écrire un composant, on lit ses docs (`node_modules/@ui-sdk/core/docs`) et on suit le skill `ui-sdk`. Ce qu'UI SDK livre (composant ou comportement) n'est pas réécrit.
2. **Chaque vue est une primitive** (`definePrimitive`) écrite avec ses comportements : `createGridFocus`, `createSelection` et `createInlineEdit` pour la table, `createTransfer` pour le board, `createSpans` pour la roadmap, `createReorder` et `createTransfer` pour le dashboard.
3. **Les contrôles de l'interface sont des composants UI SDK** (Toolbar, SegmentedControl, Select, Autocomplete, Tabs, Menu, Drawer, AlertDialog, Pagination...). Un agent ne voit que des composants UI SDK : pas de `<button>` ni de `<input>` nus.
4. **Chaque primitive déclare `agent: { actions }`**, des étiquettes uniques et `data-agent-confirm` sur toute action destructrice. Chaque interface a un test `createAgent`.
5. **Version figée** (`0.1.0-beta.26`) tant qu'UI SDK est en bêta. Les mises à jour sont suivies au rythme d'UI SDK ; les items de registry déclarent `dependencies: ["@ui-sdk/core@<version>", "@ui-sdk/react@<version>"]`.

## Conséquences

- Le cœur de l'interaction devient agnostique : le même code peut être rendu par les adaptateurs Vue, Svelte, Solid, Web Components et Angular d'UI SDK. Seul l'adaptateur React est livré en v1.
- Les décisions du design (Q1, Q4, Q11) restent vraies : cœur sans React, adaptateurs séparés, registry découpée par brique.
- Remplace l'ADR 0002 (adaptateur écrit à la main). L'ADR 0003 (rendu SVG des graphiques) reste valable : UI SDK n'a pas de composant chart.
- Un risque assumé : l'API d'UI SDK peut changer pendant la bêta. La parade est la version figée, les tests de primitive et un seul endroit par primitive qui touche aux comportements.
