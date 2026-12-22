# Glossaire — data-viewercn

Vocabulaire du domaine. Pas de détail d'implémentation ici : voir `docs/data-viewercn-design.md` et le code.

**Vue**
Une configuration nommée d'affichage (layout Table/Board/Roadmap/Chart/Dashboard + champs, groupement, tri, filtre) appliquée à un jeu de données.
_À éviter_ : page, écran, view mode.

**État de vue**
L'ensemble des valeurs (layout, filtre, tri, groupement, champs visibles, slice, agrégat, item ouvert…) sérialisé dans l'URL.
_À éviter_ : settings, préférences.

**Vue sauvegardée**
Un état de vue nommé (sans l'item ouvert), persisté par le `ViewStore` (localStorage par défaut) et rappelable via un onglet.
_À éviter_ : favori, preset.

**Modèle**
Les données pures, sans framework ni DOM : champs, état de vue, (dé)sérialisation URL, moteur filtre/tri/groupe, agrégats, modèles de vue.
_À éviter_ : engine, lib.

**Cœur**
Les primitives d'interaction, sans framework : ce que le clavier, le pointeur et un agent peuvent faire dans chaque layout. S'appuie sur le modèle.
_À éviter_ : modèle, composants.

**Adaptateur**
La partie propre à un framework qui rend le cœur à l'écran. React est le seul livré.
_À éviter_ : wrapper, binding.

**Schema provider**
Un petit adaptateur optionnel qui lit la structure d'un schéma (champs, types, enums) et la convertit en définitions de champs data-viewercn.
_À éviter_ : parser, driver.

**Slice**
Le panneau latéral qui liste les valeurs d'un champ avec leurs compteurs et restreint les items affichés à la valeur choisie, commun à tous les layouts.
_À éviter_ : facette, filtre latéral.

**Swimlane**
Le regroupement horizontal d'un Board par un champ, en plus des colonnes ; c'est le « group by » du Board.
_À éviter_ : ligne, couloir.

**Requête `q`**
Le texte de recherche/filtre d'une vue (`champ:valeur`, `-champ:valeur`, `OR`…). Le cœur le transforme en AST.
_À éviter_ : filtre texte, search string.

**Section (de dashboard)**
Une bande de la page d'un dashboard, découpée en emplacements par une disposition prédéfinie.
_À éviter_ : ligne, row.

**Bloc**
Ce qui remplit un emplacement d'une section : table, board, roadmap, chart, nombre ou note, avec son propre état de vue.
_À éviter_ : widget, vue (réservé à la vue sauvegardée).

**Réglage**
Ce qu'une application peut changer dans data-viewercn (une variable CSS, une hauteur, un texte, une prop), décrit une fois dans le registre du builder.
_À éviter_ : option, paramètre.

**Builder**
La page du site où l'on règle data-viewercn sur les vraies vues et d'où l'on repart avec le guide de son projet. Rien n'y est envoyé à un serveur.
_À éviter_ : configurateur, générateur.

**Préréglage**
Un ensemble de réglages livré avec le builder, appliqué d'un coup par-dessus les siens et annulable.
_À éviter_ : thème (réservé aux valeurs CSS d'une application), template.

**Style**
L'un des huit caractères de shadcn (Vega à Rhea) : un jeu de valeurs de réglages (arrondis, hauteurs, ombres, casse), que les composants du projet reprennent par la commande shadcn.
_À éviter_ : thème, skin.

**Choix**
La valeur d'un sélecteur de la barre du builder (style, couleur de base, thème, graphiques, polices, arrondis). Il tient entre le CSS de l'application et les valeurs réglées à la main.
_À éviter_ : option, sélection.

**Code de preset**
La suite courte qui désigne une configuration du builder, à copier, ouvrir ou mettre dans un lien.
_À éviter_ : identifiant, hash.

**ViewStore**
L'interface branchable qui persiste les vues sauvegardées (noms, ordre, définitions, vue par défaut) et les dashboards.
_À éviter_ : storage, repository.

**Capacités** (`capabilities`)
Ce qu'un adaptateur serveur déclare savoir faire (nombre de champs de tri, agrégats, groupement) pour que l'interface n'offre pas une action impossible.
_À éviter_ : options serveur, flags.
