# 0001 — Mêmes outils qu'api-storecn et couverture à 100 %

> **Remplacé.** Remplacé par l'ADR 0006 pour les outils de test et de couverture.

## Contexte

data-viewercn est distribué comme code source via un registry shadcn, comme api-storecn (cité en modèle en Q11). Le code installé chez l'utilisateur n'a aucun garde-fou à l'exécution : seuls nos tests protègent le cœur (parseur de `q`, sérialisation d'URL, agrégats), dont les URL partagées dépendent (Q6, Q12, Q21).

## Décision

- Outils identiques à api-storecn : pnpm, TypeScript strict, Biome, tests `node --test` exécutés directement sur les `.ts`, script de couverture de Node.
- Couverture de 100 % des lignes, branches et fonctions de `src/{core,react}/*.ts`, **sans aucune exclusion**.
- Un test d'installation (`pnpm run test:install`) installe chaque item de `registry.json` dans un projet vide avec le CLI shadcn puis compile.

## Conséquences

- Le cœur reste testable sans navigateur ; les adaptateurs React ajouteront jsdom comme dans api-storecn.
- Une branche non testée fait échouer `pnpm run check` : on supprime le code mort plutôt que de l'exclure.
- Le CI exécute `check` puis `test:install`.
