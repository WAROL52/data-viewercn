import { Code } from "../../ui/code.tsx"
import { Example } from "../example.tsx"

export const metadata = { title: "Serveur · data-viewercn" }

export default function Page() {
  return (
    <main className="prose">
      <h1>Filtrer et paginer sur le serveur</h1>
      <p>
        L'adaptateur Prisma répond aux requêtes d'une vue : filtre, tri, pages et chiffres sur
        l'ensemble des résultats. Il ne fait que lire. Testé avec Prisma 7 sur SQLite et PostgreSQL
        18. Ce site est statique : cette partie n'a pas de démo en ligne.
      </p>
      <Code lang="bash">
        {
          "pnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-prisma\npnpm dlx shadcn@latest add WAROL52/data-viewercn/data-viewercn-query"
        }
      </Code>

      <h2>Prérequis</h2>
      <p>
        Prisma 7, pas la 8 : <code>pnpm add -D prisma</code> installe aujourd'hui une version 8
        candidate. SQLite passe par un adaptateur, et pnpm demande d'approuver les scripts de
        construction.
      </p>
      <Code lang="bash">
        {
          "pnpm add @prisma/client@7 @prisma/adapter-better-sqlite3 @tanstack/react-query zod\npnpm add -D prisma@7\npnpm approve-builds"
        }
      </Code>
      <p>
        Prisma 7 lit l'adresse de la base dans <code>prisma.config.ts</code>, à la racine :
      </p>
      <Code lang="ts">
        {
          'import { defineConfig } from "prisma/config"\n\nexport default defineConfig({\n  schema: "prisma/schema.prisma",\n  datasource: { url: process.env.DATABASE_URL ?? "file:./prisma/dev.db" },\n})'
        }
      </Code>
      <p>Puis trois fichiers, que voici.</p>

      <h2>PostgreSQL</h2>
      <p>
        L'adaptateur de la base est <code>@prisma/adapter-pg</code>, et la source se crée avec{" "}
        <code>mode: "insensitive"</code>. La connexion doit être en UTC : sans cela, Prisma 7.10.1
        décale tous les <code>timestamptz</code>.
      </p>
      <Code lang="ts">
        {
          'const adapter = new PrismaPg({\n  connectionString: process.env.DATABASE_URL,\n  options: "-c TimeZone=UTC",\n})'
        }
      </Code>
      <ul>
        <li>
          Un enum natif se déclare <code>z.enum()</code> ; lu à travers une relation, il se nomme
          dans <code>enums</code>.
        </li>
        <li>
          Une colonne <code>@db.Uuid</code> se déclare <code>z.uuid()</code>, et ne fait pas partie
          de la recherche libre.
        </li>
        <li>
          Un entier lu à travers une relation se déclare <code>z.int32()</code>.
        </li>
        <li>
          Les colonnes <code>Json</code> et les listes natives (<code>String[]</code>) ne s'exposent
          pas : une colonne ou une relation.
        </li>
        <li>
          Le texte s'ordonne selon la collation de la base ; <code>C.UTF-8</code> donne l'ordre du
          navigateur.
        </li>
      </ul>

      <h2>La source et la route de lecture</h2>
      <p>
        L'option <code>fields</code> donne ce qu'un schéma ne dit pas : un libellé, les couleurs des
        options. Sans elle, un champ s'appelle comme sa colonne.
      </p>
      <Example file="server.ts" />

      <h2>Derrière Hono ou oRPC</h2>
      <p>
        La source ne dépend d'aucun serveur : elle prend le corps reçu, ce que votre
        authentification sait du lecteur, et rend la réponse. Trois choses restent à l'hôte :
        répondre 400 à une <code>RequestError</code>, ne jamais prendre le lecteur dans le corps, et
        passer le <code>signal</code> de la requête pour arrêter la lecture quand le navigateur
        abandonne (la requête SQL déjà partie, elle, se termine). Les deux exemples sont éprouvés
        sur PostgreSQL, avec Hono 4 et 5 et oRPC 1.
      </p>
      <Example file="server-hono.ts" />
      <Example file="server-orpc.ts" />

      <h2>La route d'écriture</h2>
      <p>
        La source ne fait que lire : l'écriture est la vôtre, avec la même portée. Un message
        renvoyé par la vue refuse le changement : il s'affiche au-dessus de la vue.
      </p>
      <Example file="server-write.ts" />

      <h2>La vue</h2>
      <Example file="server-viewer.tsx" />

      <h2>Les types de Prisma</h2>
      <ul>
        <li>
          <code>DateTime</code> : <code>z.date()</code> (le champ sort en <code>AAAA-MM-JJ</code>),
          ou <code>z.iso.date()</code> pour une date écrite en texte. Avec <code>z.string()</code>,
          une erreur le dit.
        </li>
        <li>
          <code>Decimal</code> et <code>BigInt</code> : <code>z.number()</code>. Au-delà de 2
          <sup>53</sup>, la précision d'un nombre JavaScript se perd.
        </li>
        <li>
          <code>Boolean</code>, <code>String</code>, <code>Int</code>, <code>Float</code> : le type
          de zod du même nom ; une liste de valeurs fixes est un <code>z.enum()</code>.
        </li>
      </ul>

      <h2>Ce que le serveur garantit</h2>
      <ul>
        <li>
          Le schéma choisit les champs, il ne les réécrit pas : un <code>transform</code> est
          refusé. Pour masquer une valeur, exposez une autre colonne.
        </li>
        <li>
          <code>scope</code> est obligatoire et s'ajoute à toutes les lectures.
        </li>
        <li>
          Un filtre porte au plus 100 conditions ; un regroupement, des colonnes ou des tranches au
          plus 200 valeurs.
        </li>
      </ul>

      <h2>Index et volumes</h2>
      <p>
        Éprouvé à 200 000 lignes sur PostgreSQL. Indexez la colonne de la portée, puis la colonne
        triée ou groupée, puis <code>id</code> ; le tri descendant d'une colonne à vides s'écrit
        dans une migration.
      </p>
      <Code lang="ts">{"@@index([project, id])\n@@index([project, title, id])"}</Code>
      <Code lang="sql">
        {
          'CREATE INDEX ON "Ticket" (project, estimate DESC NULLS LAST, id);\n\n-- la recherche libre\nCREATE EXTENSION pg_trgm;\nCREATE INDEX ON "Ticket" USING gin (title gin_trgm_ops);'
        }
      </Code>
      <p>
        Une colonne obligatoire dans le schéma zod doit l'être dans la base. Un graphique et une
        roadmap tiennent en mémoire une ligne par résultat.
      </p>

      <h2>Limites</h2>
      <ul>
        <li>
          Sur SQLite, un filtre avec <code>%</code>, <code>_</code>, un accent ou plus de 10
          conditions lit les lignes à chaque requête : à éviter sur de très grandes tables.
        </li>
      </ul>
      <p>
        Le détail est dans{" "}
        <a href="https://github.com/WAROL52/data-viewercn/blob/develop/docs/prisma-adapter-design.md">
          la conception de l'adaptateur
        </a>
        .
      </p>
    </main>
  )
}
