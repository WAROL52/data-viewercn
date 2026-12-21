# 0005 — Structure en trois couches : model, core, react

## Décision

```
src/
  model/            données pures, zéro dépendance (utilisable sur un serveur, dans un outil d'agent)
  core/<composant>/ primitives UI SDK, sans framework
  react/            adaptateur : createParts et compositions de composants UI SDK
```

- **`model/`** : champs, langage `q`, état d'URL versionné (`URL_SCHEMA_VERSION`), moteur (filtre, tri, regroupement, agrégats, `DataSource`), modèles de vue (table, board, roadmap, chart, dashboard), `ViewStore`, i18n, validation. Aucun import hors `model/`.
- **`core/<composant>/`** : une primitive par composant, sur le modèle d'UI SDK. Fichiers : `<nom>.ts` (primitive, types des options, des raisons, du contrôleur), `<nom>-api.ts` quand l'`api` grossit, `<nom>.test.ts`. Seule dépendance externe : `@ui-sdk/core`.
- **`react/`** : `<composant>.tsx` (parts via `createParts`, compositions de composants `@ui-sdk/react/*`). Aucune touche, aucun focus, aucun ARIA, aucun `data-slot` écrit à la main. Fichiers en `"use client"`.

## Conventions copiées d'UI SDK

- Options contrôlables : `<clé>`, `default<Clé>`, `on<Clé>Change(valeur, details)` avec `details.reason`, `details.source` (`"agent"` compris) et `details.cancel()`.
- Une union de raisons par primitive (`<Nom>ChangeReason`), tirée du vocabulaire partagé quand il convient.
- Un `create<Nom>Controller()` pour agir depuis l'extérieur.
- Les options lues par `attrs` sont copiées dans l'état (`state` + `sync`) : `checkServer` l'exige.
- Les rôles sont déclarés sur les slots, jamais dans `attrs`. Pas de style en ligne pour un état : `data-*` et variables CSS.
- Les clés des parties sont des `id` ou `value`, jamais des index.
- JSDoc `@stable` ou `@experimental` sur chaque export public.
- Chaque couche expose un `index.ts` ; les imports internes sont relatifs, sans extension, et sans sortir de `src/` (contrainte de la registry). Amendé le 2026-12-22 : avec l'extension `.ts`, un projet Next créé par défaut ne compile pas les fichiers copiés (`TS5097`), et le CLI shadcn les copie tels quels. `scripts/build-registry.mjs` refuse une extension, et `pnpm run test:install` compile sans `allowImportingTsExtensions`.
