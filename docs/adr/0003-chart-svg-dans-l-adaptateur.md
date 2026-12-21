# 0003 — Rendu des charts en SVG dans l'adaptateur React

Remplacé par l'ADR 0010.

## Contexte

La décision Q5 de `docs/data-viewercn-design.md` prévoit un modèle de chart dans le cœur, rendu par l'adaptateur avec shadcn chart / Recharts. Ajouter Recharts impose une dépendance lourde et un item de plus à installer pour toute vue Chart ou Dashboard.

## Décision

Pour la v1, `react-chart.ts` dessine le modèle en SVG sans dépendance (bar, colonnes, empilés, ligne, aire, secteurs, légende, cartes de statistiques, tableau de données). Le modèle du cœur (`buildChartModel`) n'a rien changé : un renderer Recharts reste possible comme item de registry séparé.

## Conséquences

- Pas d'animation. L'infobulle est le composant `tooltip` de shadcn, posé hors du SVG. Le rendu suit les variables CSS `--chart-1` à `--chart-8` de shadcn.
- Le modèle de chart est prouvé indépendant d'une lib de rendu, ce qui était le risque noté en Q5.
