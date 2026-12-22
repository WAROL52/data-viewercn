import Link from "next/link"
import { Code } from "../../ui/code.tsx"

export const metadata = { title: "Personnaliser · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Personnaliser</h1>
      <p>
        Le code est dans votre projet : tout se change à la source. Mais le plus souvent, il suffit
        de régler votre thème shadcn, les propriétés CSS de cette page, ou deux props du viewer.
        Chaque étape est indépendante.
      </p>
      <p>
        Le <Link href="/builder/">builder</Link> fait ces réglages avec vous, sur les vraies vues,
        et écrit le CSS et les props à copier. Il propose aussi les huit styles de shadcn : chacun
        pose des variables facultatives comme <code>--dv-card-radius</code>,{" "}
        <code>--dv-card-shadow</code> ou <code>--dv-label-transform</code>, que vous pouvez régler
        une à une.
      </p>

      <h2>1. Les couleurs et le thème</h2>
      <p>
        Les vues ne définissent aucune couleur de surface ou de texte : elles lisent les variables
        de votre thème shadcn. Changez-les dans votre feuille globale, et tout suit : table, board,
        roadmap, graphiques, menus et panneaux.
      </p>
      <Code lang="css">{`:root {
  --background: oklch(0.99 0.01 90);
  --foreground: oklch(0.25 0.04 60);
  --muted: oklch(0.95 0.02 90);
  --muted-foreground: oklch(0.45 0.04 60);
  --border: oklch(0.85 0.04 90);
  --input: oklch(0.85 0.04 90);
  --ring: oklch(0.55 0.2 150);
  --primary: oklch(0.55 0.2 150);
  --primary-foreground: oklch(0.99 0 0);
  --destructive: oklch(0.58 0.22 27);
}`}</Code>
      <p>
        <strong>Le mode sombre</strong> est celui de votre thème : donnez ces mêmes variables à
        votre sélecteur sombre (<code>.dark</code> ou <code>prefers-color-scheme</code>, selon la
        façon dont shadcn est réglé chez vous). Rien d'autre n'est à faire. Vérifiez les contrastes
        dans les deux modes : le texte à 4,5:1, les bords des contrôles à 3:1.
      </p>
      <table>
        <thead>
          <tr>
            <th>Variable</th>
            <th>Ce qu'elle colore</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>--background</code>, <code>--foreground</code>
            </td>
            <td>Fonds et textes ; la bordure entre deux segments d'un graphique</td>
          </tr>
          <tr>
            <td>
              <code>--muted</code>, <code>--muted-foreground</code>
            </td>
            <td>Têtes de colonnes, colonnes du board, textes secondaires, axes des graphiques</td>
          </tr>
          <tr>
            <td>
              <code>--border</code>, <code>--input</code>
            </td>
            <td>Bords des cellules, des cartes et des champs ; grille des graphiques</td>
          </tr>
          <tr>
            <td>
              <code>--primary</code>, <code>--primary-foreground</code>
            </td>
            <td>Barres de la roadmap, sélection, boutons pleins</td>
          </tr>
          <tr>
            <td>
              <code>--ring</code>
            </td>
            <td>Anneau de focus au clavier</td>
          </tr>
          <tr>
            <td>
              <code>--destructive</code>
            </td>
            <td>Erreurs, colonne au-delà de sa limite</td>
          </tr>
        </tbody>
      </table>

      <h2>2. La typographie et les arrondis</h2>
      <p>
        Les vues héritent la police de la page : réglez <code>font-family</code> sur{" "}
        <code>body</code> (ou <code>--font-sans</code> avec le thème shadcn). Les graphiques lisent
        la police de leur conteneur quand ils se dessinent. Les arrondis suivent{" "}
        <code>--radius</code> : à <code>0px</code>, tout devient anguleux.
      </p>
      <Code lang="css">{`:root { --radius: 0.25rem; }
body { font-family: "Inter", system-ui, sans-serif; }`}</Code>

      <h2>3. La densité</h2>
      <p>
        Les hauteurs sont des propriétés CSS posées sur chaque vue. Redéfinissez-les dans votre
        feuille, après l'import de celle de data-viewercn (la vôtre l'emporte) :
      </p>
      <Code lang="css">{`/* Une roadmap plus aérée : lignes de 3,25 rem au lieu de 2,25 rem */
[data-slot="roadmap"] { --dv-row-height: 3.25rem; }`}</Code>
      <table>
        <thead>
          <tr>
            <th>Propriété</th>
            <th>Sélecteur</th>
            <th>Défaut</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>--dv-row-height</code>
            </td>
            <td>
              <code>[data-slot="roadmap"]</code>
            </td>
            <td>2.25rem (une ligne)</td>
          </tr>
          <tr>
            <td>
              <code>--dv-head-height</code>
            </td>
            <td>
              <code>[data-slot="roadmap"]</code>, <code>[data-slot="board"]</code>,{" "}
              <code>[data-slot="table"]</code>
            </td>
            <td>3.25rem, 2.75rem, 2.375rem (l'en-tête)</td>
          </tr>
        </tbody>
      </table>
      <p>
        Pour le reste, le CSS de data-viewercn est dans{" "}
        <code>data-viewercn/react/data-viewercn.css</code> : c'est votre fichier, modifiez-le.
      </p>

      <h2>4. Les couleurs des données</h2>
      <h3>Les valeurs d'un champ à choix</h3>
      <p>
        Une pastille de la table, un point du board, un groupe de la roadmap prennent la couleur de
        l'option du champ. Donnez-la dans la définition :
      </p>
      <Code lang="ts">{`status: field.select([
  { value: "Todo", color: "#d97706" },
  { value: "Done", color: "#16a34a" },
])`}</Code>
      <p>
        Avec Prisma, c'est l'option <code>fields</code> de la source (voir <em>Serveur</em>).
      </p>
      <h3>Les graphiques</h3>
      <p>
        Huit couleurs de série, dans l'ordre, et un gris pour « aucune valeur ». Elles ont une
        valeur par défaut, et votre thème peut les définir :
      </p>
      <Code lang="css">{`:root {
  --chart-1: #7a1f9c;   /* ... jusqu'à --chart-8 */
  --chart-neutral: #8f8d87;

  /* Les dégradés et les zones : de vraies couleurs, qu'on ne peut pas écrire en var() */
  --chart-heat-low: #fff3b0;     /* carte de chaleur et calendrier */
  --chart-heat-high: #7a1f9c;
  --chart-green-low: #9be9a8;    /* le style « vert » */
  --chart-green-high: #216e39;
  --chart-warm-low: #fde6c8;     /* le style « chaud » */
  --chart-warm-high: #8a3b00;
  --chart-bad: #d03b3b;          /* les zones d'une jauge */
  --chart-warn: #d28e05;
  --chart-good: #0c8f3c;
}`}</Code>
      <p>
        Les graphiques se redessinent à chaque changement de données ou de vue : un changement de
        thème à chaud se voit au prochain dessin.
      </p>
      <h3>Tout le reste d'un graphique</h3>
      <p>
        Un graphique est une option ECharts. Un fournisseur la reçoit avant le dessin, pour tout ce
        que les propriétés ne couvrent pas :
      </p>
      <Code>{`<ChartOptionsContext.Provider
  value={(option, model) => ({ ...option, animation: false })}
>
  <Layouts dashboard={dashboard} onDashboardChange={setDashboard} />
</ChartOptionsContext.Provider>`}</Code>

      <h2>5. La langue</h2>
      <p>
        Deux langues sont livrées : <code>en</code> (par défaut) et <code>fr</code>. Les dates et
        les nombres suivent la langue demandée, quelle qu'elle soit, avec <code>Intl</code>.
      </p>
      <Code>{`<DataViewer locale="fr" ... />`}</Code>
      <h3>Changer quelques textes</h3>
      <p>
        <code>messages</code> remplace les textes que vous donnez, les autres restent ceux de la
        langue. Les clés sont celles de <code>en</code> dans{" "}
        <code>data-viewercn/model/i18n.ts</code>.
      </p>
      <Code>{`<DataViewer
  messages={{ "layout.board": "Kanban", "common.noValue": "—" }}
  ... />`}</Code>
      <h3>Ajouter une langue</h3>
      <p>
        Écrivez le dictionnaire (toutes les clés, ou seulement ce que vous traduisez : le reste
        reste en anglais) et donnez la langue :
      </p>
      <Code lang="ts">{`import type { Messages } from "@/data-viewercn/model/i18n"

const de: Partial<Messages> = {
  "layout.table": "Tabelle",
  "layout.board": "Board",
  "common.noValue": "Kein Wert",
  // ...
}

<DataViewer locale="de" messages={de} ... />`}</Code>
      <h3>Brancher votre bibliothèque de traduction</h3>
      <p>
        Avec i18next, next-intl ou un autre : donnez une fonction <code>t</code>. Elle remplace tout
        le dictionnaire. Les paramètres sont dans les textes comme <code>{"{n}"}</code> ; la
        fonction les reçoit.
      </p>
      <Code>{`<DataViewer t={(key, params) => i18n.t(key, params)} ... />`}</Code>
      <p>
        Pour ne remplacer que ce que vous avez traduit, <code>createTranslator</code> accepte une
        fonction qui renvoie <code>undefined</code> pour retomber sur le dictionnaire :
      </p>
      <Code lang="ts">{`const t = createTranslator({
  locale,
  t: (key, params) => (i18n.exists(key) ? i18n.t(key, params) : undefined),
})`}</Code>
      <h3>Ce qui est à vous</h3>
      <ul>
        <li>
          Les <strong>libellés des champs</strong> et les noms des options sont ceux de votre
          définition : écrivez-les dans la langue voulue (<code>label</code>).
        </li>
        <li>
          Les <strong>titres du dashboard</strong> (« Items », « By status », « Note »…) sont du
          contenu, modifiable par l'utilisateur. Pour qu'ils partent dans la langue choisie :
        </li>
      </ul>
      <Code lang="ts">{`const t = createTranslator({ locale })
const [dashboard, setDashboard] = useStoredDashboard(
  "data-viewercn:dashboard",
  () => defaultDashboard(t),
)`}</Code>
      <p>
        Un dashboard déjà enregistré dans le navigateur garde ses titres : seul un nouveau démarrage
        prend ceux de la langue.
      </p>

      <h2>6. Vérifier</h2>
      <ol>
        <li>
          Changez une variable (par exemple <code>--primary</code>) : les barres de la roadmap et
          les sélections suivent.
        </li>
        <li>Passez en mode sombre : aucun texte ne devient illisible.</li>
        <li>
          Ajoutez <code>?layout=chart</code> à l'adresse : les barres prennent{" "}
          <code>--chart-1</code>.
        </li>
        <li>
          Changez <code>locale</code> : les textes, les dates des en-têtes et les nombres changent
          ensemble.
        </li>
      </ol>
    </main>
  )
}
