/** What the filter page shows, each tried on the items of the demo. */
export const EXAMPLES: [string, string][] = [
  ["schedule", "un mot, au début d'un mot de n'importe quel texte"],
  ["status:Done", "un champ et sa valeur"],
  ["priority:P0,P1", "l'une de ces valeurs"],
  ["-status:Done", "tout sauf"],
  ["no:assignee", "sans valeur (has: pour l'inverse)"],
  ["estimate:>=5", "comparaison : >, >=, <, <="],
  ["estimate:2..5", "entre deux bornes, comprises"],
  ["start:>2026-03", "après un jour, un mois ou une année"],
  ["end:<@today", "relatif à aujourd'hui (@today-7, @today+2w)"],
  ["title:*webhook*", "* remplace n'importe quoi"],
  ['title:"*release notes*"', "des guillemets autour d'une valeur qui a des espaces"],
  ["priority:P0 assignee:Ana", "plusieurs conditions : toutes"],
  ["status:Done OR priority:P0", "OR : l'une ou l'autre"],
]
