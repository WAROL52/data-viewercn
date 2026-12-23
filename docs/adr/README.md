# Décisions d'architecture

Un fichier par décision, numéroté, avec : contexte, décision, conséquences. Les décisions de produit (26 questions du grill) sont dans `../data-viewercn-design.md`.

- [0001 — Mêmes outils qu'api-storecn et couverture à 100 %](0001-outils-comme-api-storecn-couverture-100.md)
- [0002 — Composants React en `.ts` avec `createElement`](0002-react-en-ts-avec-createelement.md)
- [0003 — Rendu des charts en SVG dans l'adaptateur React](0003-chart-svg-dans-l-adaptateur.md) (remplacé par 0010)
- [0004 — data-viewercn est construit sur UI SDK](0004-le-coeur-repose-sur-ui-sdk.md)
- [0005 — Structure en trois couches : model, core, react](0005-structure-model-core-react.md)
- [0006 — Vitest, JSX et seuils de couverture standard](0006-outillage-vitest-jsx.md)
- [0007 — L'état de la vue est une option contrôlée de la primitive `viewer`](0007-etat-de-la-vue-option-controlee.md)
- [0008 — La feuille de style repose sur `web.css` d'UI SDK](0008-feuille-de-style-sur-web-css.md) (remplacé par 0009 pour les contrôles et les tokens)
- [0009 — Les contrôles sont des composants shadcn en base UI SDK](0009-composants-shadcn-sur-ui-sdk.md)
- [0010 — Rendu des charts avec ECharts](0010-charts-avec-echarts.md)
- [0011 — Une couche serveur](0011-une-couche-serveur.md)
- [0012 — Le builder du site](0012-le-builder-du-site.md)
- [0013 — Le builder à la manière de shadcn](0013-le-builder-a-la-maniere-de-shadcn.md)
- [0014 — La couche serveur est éprouvée sur SQLite et sur PostgreSQL](0014-deux-bases-de-test.md)
- [0015 — Installer data-viewercn dans un paquet d'un monorepo](0015-installation-dans-un-paquet.md)
