# 0007 — L'état de la vue est une option contrôlée de la primitive `viewer`

## Contexte

L'état de la vue (layout, `q`, tri, regroupement, slice, zoom, item ouvert) vit dans l'URL (Q3, Q13). Il fallait un seul endroit où il change, que les humains et les agents pilotent de la même façon, sans état parallèle dans les composants.

## Décision

- La primitive `src/core/viewer/viewer.ts` a une option contrôlée `value: ViewState` (avec `defaultValue` et `onValueChange(value, details)`). Elle expose une `api` : `apply`, `setLayout`, `setQuery`, `sortBy`, `setSort`, `setZoom`, `setGroup`, `setSlice`, `openItem`, `closeItem`. Chaque changement porte une `reason` (`layout-press`, `query-submit`, `sort-press`, `zoom-press`, `group-change`, `slice-change`, `item-open`, `item-close`, `view-select`, `imperative`) et une `source` (`user`, `agent`, `programmatic`) fournies par UI SDK.
- `useViewState(fields, { search, navigate })` (adaptateur React) laisse le **routeur** maître de l'URL, comme UI SDK le demande (`state-and-events.md` : mettre à jour l'état dans le callback, puis naviguer). `search` vient du routeur (Next : `useSearchParams().toString()`), `navigate(search, "push" | "replace")` appelle `router.push` ou `router.replace`. Le changement s'affiche tout de suite (état optimiste) et cède dès que le routeur annonce une autre `search`. `item-close` remplace l'entrée d'historique, les autres changements en ajoutent une ; les paramètres étrangers au schéma sont conservés.
- `useAdapterLocation(adapter, serverSearch)` fournit ce couple pour une app sans routeur, sur un `UrlAdapter` de `src/model` (`createHistoryAdapter` pour l'History API, `createMemoryUrlAdapter` pour les tests). Aucun choix `window` caché : l'app passe l'adaptateur.
- Chaque brique (table, board, roadmap, chart, dashboard) est une primitive qui reçoit ses données et ses options depuis `src/model/` et signale ses changements par un callback typé (`onCellEdit`, `onListsChange`, `onSpansChange`, `onMarkSelect`). L'adaptateur traduit ces callbacks en patchs d'item (`onItemChange`) ou en changements d'état de vue. Sans `onItemChange`, tout est en lecture seule.
- Les agents passent par `createAgent` : `snapshot()` puis `act(...)`. Leurs actions (`move`, `setDates`, `sortBy`, `select`, `open`, `remove`) suivent les mêmes chemins que le clavier et la souris.

## Conséquences

- Le schéma d'URL reste la seule source de vérité de l'état, versionné par `URL_SCHEMA_VERSION`.
- Rendre une vue côté serveur ne demande que `search` : le même `ViewState` sort de `parseState`.
- Tout changement d'interaction se teste avec `mount` et `createAgent` sans navigateur ; la couverture à 100 % tient sans exclusion.
- Dépendre de la bêta d'UI SDK est assumé (ADR 0004) : le paquet suit UI SDK, pas l'inverse.
