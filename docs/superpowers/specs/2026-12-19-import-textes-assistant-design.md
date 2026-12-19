# Assistant : importer des textes depuis des fichiers — conception courte

Date : 2026-12-19. Demande de l'utilisateur : « oui, ajoute le bouton Importer des fichiers », puis conception validée
(« oui, je valide, écris le plan et implémente »).

## Pourquoi

L'onglet **Assistant › Textes de l'assistant** n'offre que « Ajouter un texte » : un texte à la fois, collé dans une
fenêtre. Charger les dix textes de départ (`src/main/resources/textes-assistant/`, côté serveur) demande donc dix
copier-coller. Le bouton **Importer des fichiers** ajoute d'un coup un ou plusieurs textes depuis des fichiers, pour ces
dix textes d'abord, puis pour d'autres plus tard.

## Objectifs, non-objectifs, anti-objectifs

Objectifs :
- un ou plusieurs fichiers `.md` ou `.txt` choisis d'un coup ; chacun devient un texte ;
- un aperçu avant l'envoi, puis un bilan : ce qui est ajouté, ce qui est refusé et pourquoi.

Non-objectifs :
- PDF, Word et autres formats : il faudrait d'abord en extraire le texte ;
- remplacer un texte existant : un titre déjà pris est refusé ; le crayon reste le moyen de mettre un texte à jour ;
- le serveur ne change pas.

Anti-objectifs (échec, même si tout marche) :
- un texte ajouté sans que l'administrateur l'ait vu dans l'aperçu ;
- un fichier mal lu (accents illisibles) enregistré quand même ;
- un import qui continue d'envoyer alors que le serveur ou Amazon ne répond plus ;
- un appel à AWS pendant les vérifications.

## Approches

| Retenue | Écartée |
|---|---|
| Le site lit les fichiers et envoie chacun comme « Ajouter un texte » (`POST /api/rag/textes`, titre et texte), l'un après l'autre | Envoyer les fichiers au serveur (envoi de fichiers, lecture côté serveur) : il faudrait modifier le serveur, sans rien gagner, puisqu'il contrôle déjà chaque texte |

## Ce que l'administrateur voit

```
[ Importer des fichiers ]  [ + Ajouter un texte ]

Fenêtre « Importer des fichiers »
  [ Choisir des fichiers ]   .md ou .txt, en UTF-8
  Fichier                  Titre                            État
  01-produits-de-pret.md   Les produits de prêt de la SCE   Prêt
  notes.txt                notes                            Prêt
  rapport.pdf              —                                Format refusé
  [ Annuler ]                              [ Importer 2 textes ]
```

Le bouton est à côté de « Ajouter un texte », réservé comme lui à l'administrateur (droit `GERER_ASSISTANT`, celui de
l'onglet), et désactivé quand la liste des textes ne se charge pas.

## Règles

- Titre : la première ligne « # … » ; le reste du fichier est le texte. Sans cette ligne, le titre est le nom du
  fichier sans son extension.
- Avant l'envoi, l'aperçu signale et laisse de côté : un autre format, un fichier vide ou trop long, des accents
  illisibles (fichier qui n'est pas en UTF-8), un titre en double dans la sélection ou déjà pris par un texte de la
  liste. Les limites sont celles du serveur, qui reste le seul juge : titre de 255 caractères au plus, texte de 100 000.
- Pendant l'envoi : « 3 sur 10 », et la fenêtre ne se ferme pas.
  - Un refus du serveur pour un fichier (titre déjà pris, texte invalide) est noté, et l'import continue.
  - Si le serveur ou Amazon ne répond plus, l'import s'arrête ; les fichiers restants sont marqués « non envoyés ».
- Après : la fenêtre garde le bilan (ajouté avec son nombre de passages, refusé avec la raison) ; la liste des textes
  se recharge.

## Vérification

- Tests Vitest (lecture des fichiers ; fenêtre et onglet avec le faux serveur des tests), ESLint, Prettier, aucune
  marque VS Code.
- Parcours dans Edge sur une base jetable, serveur avec le faux Bedrock (`app.rag.provider=essai`) : aucun appel à AWS.
- `GUIDE_FRONTEND.md`, partie 18 : le bouton et ses règles.

## Laissé à l'exécutant

Les noms internes, la mise en page exacte de l'aperçu et du bilan (dans le style des fenêtres du site, lisible sur
téléphone), le phrasé des messages.
