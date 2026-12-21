# 0002 — Composants React écrits en `.ts` avec `createElement`

> **Remplacé.** Remplacé par les ADR 0004 et 0006 : adaptateur React en `.tsx`, rendu des parties par `createParts`.

## Contexte

Les tests s'exécutent avec `node --test` directement sur les fichiers `.ts` (ADR 0001). Node retire les types mais ne transforme pas le JSX. Les fichiers de la registry sont copiés tels quels chez l'utilisateur : ils doivent compiler dans son projet sans réglage spécial.

## Décision

L'adaptateur React (`src/react/*.ts`) est écrit en TypeScript sans JSX, avec un alias `h = createElement`. Aucun fichier `.tsx` dans `src/`. Le cœur reste vérifié sans DOM par `tsconfig.json` ; les fichiers de `src/react/` le sont par `tsconfig.react.json` (lib DOM).

## Conséquences

- Les tests React tournent sans esbuild ni plugin, avec jsdom.
- Le code est moins lisible qu'en JSX. Un projet qui le souhaite peut convertir ses copies en `.tsx` : rien ne dépend de l'extension.
- Le contrat de l'adaptateur (props de `DataViewer`, `useViewer`) est stable ; sa mise en forme ne l'est pas.
