# 0010 — Rendu des charts avec ECharts

Remplace l'ADR 0003.

## Contexte

L'ADR 0003 dessinait les charts en SVG à la main, sans dépendance. Chaque amélioration (axe, libellés, infobulle) et chaque nouveau type (heatmap, treemap…) était du code de géométrie à écrire et maintenir.

## Décision

L'item `data-viewercn-chart` dessine avec Apache ECharts (Apache-2.0), rendu SVG, sans `echarts-for-react`. Un seul rendu : pas d'item alternatif à garder cohérent.

- `buildChartModel` ne change pas ; `src/react/chart-option.ts` le traduit en options ECharts (données simples, testées sans dessin).
- ECharts n'a ni parcours clavier ni interface agent : les repères de la primitive `chart` restent, masqués à l'écran ; en focaliser un affiche sa valeur dans le dessin. La description ARIA est la nôtre, pas celle d'ECharts.
- Les couleurs sont données en variables CSS : le dessin suit le thème sans être refait.
- Le serveur écrit un SVG (mode `ssr`), remplacé par le dessin vivant dans le navigateur.

## Conséquences

- Les pages avec un chart ou un dashboard chargent environ 210 Ko compressés de plus ; Table, Board et Roadmap ne changent pas.
- La légende est celle d'ECharts : un clic masque une série.
- Le dessin serveur est fait à 640 px, puis redimensionné à la largeur réelle.

## Complément (2026-12-20)

- ECharts (`chart-engine.ts`) est chargé par un `import()` : les autres layouts ne le portent plus. Pas de `React.lazy` : un composant suspendu retirait les repères et le dessin du serveur le temps du chargement. Le serveur écrit toujours le dessin SVG ; le navigateur le garde à l'hydratation et ne le recalcule pas.
- Les options sont fusionnées (`replaceMerge`) pour animer les changements, avec `UniversalTransition`.
- Point d'extension : `ChartOptionsContext` reçoit `(option, model) => option`. C'est la voie pour tout réglage d'ECharts que le menu ne propose pas, sans ajouter de clé d'URL. Ces options suivent les versions d'ECharts, pas la nôtre.
