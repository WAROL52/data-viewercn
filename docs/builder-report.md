# Builder : comptes rendus par tranche

## Tranche 0 : fondations (2026-12-22)

**Fait**

- ADR 0012 « Le builder du site » ; journal des décisions du plan ; CLAUDE.md et GLOSSARY mis à jour.
- Coloration Shiki de tout le code du site, à la construction (`site/lib/highlight.ts`, `site/ui/code.tsx`, `code-block.tsx`), thèmes clair et sombre, bouton Copier avec échec annoncé.
- `site/lib/color.ts` : lecture des couleurs CSS (hex, rgb, hsl, oklch) et contraste WCAG.
- Registre des réglages (`site/builder/registry/`) : couleurs du thème, arrondis, police, 9 hauteurs, palette, dégradés et zones, familles de messages. Test de cohérence avec le paquet.
- Commit séparé, avant la tranche, pour le travail de personnalisation qui était en cours sur `docs/theming`.

**Vérifications**

- `pnpm run check` : vert, 73 fichiers, 992 tests, couverture 100 % (6 avertissements Biome CSS, présents avant le chantier).
- `pnpm run site:build` : vert, pages toutes statiques ; aucun chunk client ne contient le coloriseur.
- `pnpm run registry` : `registry.json` inchangé.
- Navigateur (`agent-browser`, page Personnaliser) : couleurs en clair et en sombre, bouton « Copier » → « Copié ».
- Mutation : une variable ajoutée et une hauteur changée dans `data-viewercn.css` font échouer deux tests de cohérence.

**Décisions** : voir le journal du plan. À relever : le neutre shadcn ne passe pas 3:1 sur ses bords de champ et son anneau de focus ; ses `--chart-1..5` gris remplacent la palette de data-viewercn.

**Reste** : tranches 1 à 4.
