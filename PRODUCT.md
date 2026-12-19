# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Le premier servi est le **développeur intégrateur** : il installe la registry avec le CLI shadcn dans son application, possède le code copié et l'adapte. Les utilisateurs finaux, qui filtrent, trient et éditent les données dans cette application, en bénéficient ; quand les deux besoins s'opposent, l'intégrateur passe devant.

## Product Purpose

« Arrêter de recoder en dur les composants et logiques d'affichage de données côté front. » data-viewercn est une registry shadcn de vues de données (Table, Board, Roadmap, Chart, Dashboard) dans le style de GitHub Projects. C'est réussi quand un développeur obtient ces vues sans les réécrire, les personnalise, et qu'une URL partagée redonne exactement la même vue.

## Positioning

Quatre traits, tenus ensemble :

- l'expérience de GitHub Projects : les cinq layouts, les onglets et le filtre se comportent comme chez GitHub ;
- du code possédé : le source est copié dans le projet de l'utilisateur et reste modifiable ;
- la vue dans l'URL : tout l'état d'une vue s'y trouve, donc elle se partage ;
- clavier et agents : tout se fait au clavier et peut être piloté par un agent.

## Operating Context

- Installation avec le CLI shadcn dans un projet en base UI SDK avec l'alias `@/` ; chaque brique est un item de registry.
- L'application hôte fournit les champs, les items, la sauvegarde (`onItemChange`), le routeur et, au besoin, un `ViewStore`.
- Le playground du dépôt (`playground/`, Next.js) montre les rendus `/ssr`, `/csr` et `/hybrid`.

## Capabilities and Constraints

Les références font foi et ne sont pas recopiées ici : `docs/data-viewercn-design.md` (décisions et comportement), `docs/adr/` (architecture), `GLOSSARY.md` (vocabulaire) et `CLAUDE.md` (règles du dépôt).

- Cœur sans framework ni DOM ; React est le seul adaptateur livré.
- Interactions par les primitives UI SDK ; contrôles en composants shadcn.
- Données traitées côté client par défaut, ou côté serveur par une requête normalisée.
- Interface en anglais et en français ; messages d'erreur du paquet en anglais.
- Le schéma des paramètres d'URL est versionné.

## Brand Commitments

- Nom : data-viewercn.
- Référence de comportement et de style : GitHub Projects.
- Apparence par défaut : shadcn, personnalisable par l'intégrateur.

## Evidence on Hand

- Données de démonstration : `playground/lib/data.ts`.
- Prototype du comportement décidé : `docs/data-viewercn-visual.html`.
- Licence MIT ; version 0.0.0, paquet privé. Aucun client, témoignage ni chiffre d'usage : ne pas en inventer.

## Product Principles

1. Le code livré appartient à l'intégrateur : lisible, modifiable, sans dépendance cachée ni contournement maison.
2. Sur le comportement d'une vue, GitHub Projects tranche ; un écart est nommé et justifié.
3. Une vue se décrit par son URL : ce qu'on voit se partage.
4. Aucune action réservée à la souris : clavier et agent font la même chose.

## Accessibility & Inclusion

WCAG 2.2 AA : parcours complet au clavier et contrastes tenus, en thème clair et sombre. Conçu pour le bureau d'abord, utilisable sur mobile.
