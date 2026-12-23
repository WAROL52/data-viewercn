# 0015 — Installer data-viewercn dans un paquet d'un monorepo

Date : 2026-12-23. Statut : acceptée.

## Contexte

Un monorepo dont l'application est sur shadcn Base UI ne peut pas y ajouter data-viewercn (ADR 0009 : les composants shadcn sont ceux d'UI SDK). Un paquet à part, avec son `components.json`, le permet, à deux conditions découvertes en l'essayant :

1. La CLI shadcn réécrit les imports `@/…` avec les alias du projet pour tous les types de fichiers **sauf** `registry:file`, qu'elle copie tel quel. Or l'application qui compile les sources d'un paquet résout `@/` chez elle : la vue aurait pris les composants Base UI.
2. Les dialogues de Base UI ignorent `defaultPrevented` et traitent la même touche deux fois (gestionnaire du popup, puis écouteur du document) : un Échap fermait le menu de la vue **et** le dialogue de l'application.

## Décision

- Un fichier du registre qui importe `@/…` est un `registry:component` ; les autres restent `registry:file`, copiés à l'octet près (la CLI ôte le commentaire d'en-tête de ce qu'elle transforme). Un test de `site` le garde.
- `react/popups.ts` fournit `keepsEscape(details)` à l'application : elle annule la fermeture de son dialogue tant que la touche appartient à un popup de la vue. UI SDK n'est pas modifié ; ce n'est pas un défaut propre à l'une des deux bibliothèques.
- Le scénario `scripts/install/monorepo.mjs` (job CI « Monorepo ») est la preuve : espace neuf, CLI, typecheck, `next build`, serveur sur PostgreSQL, navigateur. Le builder écrit la même mise en place, tenue aux mêmes fichiers par un test.

## Conséquences

- L'application doit une ligne par dialogue qui contient une vue.
- Le scénario dépend des registres npm et shadcn, de Docker et d'un navigateur : il est à part de `check`.
