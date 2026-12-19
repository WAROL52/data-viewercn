# 0006 — Vitest, JSX et seuils de couverture standard

## Contexte

L'ADR 0001 reprenait `node --test` et un script de couverture maison ; l'ADR 0002 évitait le JSX pour que Node exécute les fichiers sans transpileur. Avec les primitives UI SDK, l'adaptateur React est fin et surtout du balisage : le JSX est bien plus lisible, et UI SDK recommande Vitest, jsdom et Testing Library.

## Décision

- **Vitest** exécute tous les tests ; **`@vitest/coverage-v8`** impose 100 % de lignes, branches, fonctions et instructions, sans exclusion, par seuils dans `vitest.config.ts`. Le script `scripts/check-coverage.mjs` disparaît.
- Les adaptateurs React sont en **`.tsx`**, testés avec Testing Library et `@testing-library/user-event`.
- Les primitives sont testées avec `mount`, `checkPattern`, `checkServer` et `checkDirection` de `@ui-sdk/core/testing`, plus un test `createAgent`. Chaque nouvelle primitive passe la vérification par mutation (casser un comportement, voir un test échouer, restaurer).
- `globalThis.__UI_SDK_STRICT__ = true` dans l'initialisation des tests : les avertissements de développement font échouer les tests.
- Biome et le typecheck restent ; `pnpm run check` enchaîne typecheck, biome, tests avec couverture.
- Remplace l'ADR 0001 (outils) et l'ADR 0002 (createElement).

## Conséquences

- Les tests jsdom gardent les garde-fous contre les gels : jamais d'`assert.equal` sur un nœud DOM ; fichiers lancés avec `timeout` et limite mémoire.
- La couverture à 100 % reste la règle ; elle est exprimée dans la configuration standard de l'outil.
