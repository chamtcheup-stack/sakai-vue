# Documents : dépôt, lecture automatique, vérification

Conception du 2026-12-04, à valider par l'utilisateur. Ses choix : « Oui commence par documents » (la page Documents
des 8 pages proposées), « A » (le serveur ne change pas : la page montre les documents peu fiables, et l'outil qui les
signale aux alertes techniques y est ajouté) et « Celle que tu recommandes » (une page Documents à part entière, sur le
modèle des pages Demandes de prêt et Prêts).

## Intention

Continuer le site du personnel pour qu'il montre toute la logique du serveur, ici le module documents : le Secrétariat
dépose les pièces d'un client (un fichier ou un lot), le serveur les lit tout seul (Tesseract sur ce poste, Textract
sur AWS), donne un score de confiance et range les champs lus ; un agent compare la pièce à ce qui a été lu et à la
fiche du client, puis la valide ou la rejette avec un motif. Les Engagements et l'administrateur lisent.

## Objectifs

- Une page **Documents** : chiffres par statut, liste filtrée, fiche d'un document (fichier affiché à côté des champs
  lus), dépôt d'un fichier ou d'un lot, essai de lecture sans enregistrement, signalement des documents peu fiables aux
  alertes techniques.
- Chaque règle du serveur se voit : statuts (en attente, incomplet, illisible, validé, rejeté), champ demandé absent,
  lecture impossible, décision définitive, motif de rejet obligatoire, 20 fichiers au plus par lot, refus d'un fichier
  d'un lot sans arrêter les autres.
- Un parcours démontrable : le Secrétariat dépose un lot de trois pièces (une nette, une floue, une illisible), voit
  leurs scores, valide la nette, rejette la floue, signale les peu fiables ; l'administrateur les retrouve en
  Supervision.

## Hors du périmètre

- Le dépôt par un client (les clients ne se connectent pas au site).
- La recherche dans les documents (RAG, `/api/rag/**`, désactivée par défaut).
- Les chiffres des documents du classeur d'analyses (déjà sur La SCE, famille « Documents »).
- Le choix du moteur de lecture (Tesseract ou Textract) : réglage du serveur, `app.ocr.provider`.
- Supprimer un document ; revenir sur une décision.
- Créer des données dans sce_db.

## À ne pas faire

- Changer le serveur : ni route, ni droit, ni règle (choix « A »).
- Créer une alerte depuis le navigateur pour un document peu fiable : seul l'outil du serveur (`detecter-anomalies`)
  le fait, à la demande.
- Proposer le dépôt, la décision ou l'essai de lecture à qui n'a pas `VERIFIER_DOCUMENTS`.

## Contraintes

- Droits (inchangés, `UtilisateurAutorise`) : lire avec `CONSULTER_DOCUMENTS` (Secrétariat, Engagements,
  administrateur) ; déposer, essayer une lecture, valider et rejeter avec `VERIFIER_DOCUMENTS` (Secrétariat) ;
  signaler les documents peu fiables avec `DETECTER_ANOMALIES` (Secrétariat, administrateur).
- `GET /api/documents` n'est pas paginé : la liste arrive en une fois (filtres serveur `idClient` et `statut`) ; la page
  filtre, trie et pagine dans le navigateur.
- Envoi limité par le serveur à 10 Mo par requête (`spring.servlet.multipart.max-request-size`), donc 10 Mo pour tout un
  lot ; 20 fichiers au plus par lot. Le navigateur le vérifie avant l'envoi.
- La lecture peut être longue (300 points par pouce pour un PDF scanné, un fichier après l'autre dans un lot) : le
  délai d'attente du dépôt et de l'essai est de 5 minutes, au lieu des 30 secondes du client HTTP.
- `motif_rejet` et `type_document` : 255 caractères au plus (colonnes `varchar(255)`, sans contrôle du serveur).
- Mêmes briques que les pages précédentes : PrimeVue, `useFormulaire` et `Champ`, `Statut`, `Tuile`, `ChoixClient`,
  `service/format.js`, `service/libelles.js` ; textes au « vous » ; un état a toujours une icône et un libellé ;
  utilisable sur téléphone (grilles en `grid-cols-1` d'abord).
- Aucun test n'a encore fait lire un vrai fichier à Tesseract sur ce poste (la bibliothèque Windows est dans tess4j
  5.19.0, `tessdata` contient `fra` et `eng`) : c'est la première chose à essayer sur la copie jetable. Si la lecture
  échoue, le dire à l'utilisateur avant tout changement du serveur.

## Approches envisagées

Pour les documents peu fiables (choix de l'utilisateur : A) :

1. **Retenue (A)** : le serveur ne change pas ; la page marque « peu fiable » un document lu avec une confiance sous
   60 et l'outil « Signaler les documents peu fiables » de la Supervision est aussi sur la page.
2. Écartée (B) : le serveur crée lui-même l'alerte au dépôt, sous un seuil réglé dans `application.properties`.

Pour la forme de la page (choix de l'utilisateur : la recommandée) :

1. **Retenue** : une page à part entière, comme Demandes de prêt et Prêts : chiffres, liste filtrée, fiche par
   l'adresse.
2. Écartée : une file « un document à la fois » ; rapide pour vérifier, faible pour retrouver un document ou suivre un
   client.
3. Écartée : un onglet dans la fiche du client ; on perd la vue de tous les documents à vérifier.

## Ce qui change au serveur

Rien.

## La page (`/documents`)

**Chiffres** (calculés sur la liste chargée, donc sur le seul client quand le filtre client est posé) : en attente,
incomplets, illisibles, peu fiables à vérifier, validés, rejetés.

**Statuts** (dans `libelles.js`) : `EN_ATTENTE` « En attente » (attention) ; `INCOMPLET` « Incomplet » (sérieux) ;
`ECHEC_LECTURE` « Illisible » (critique) ; `VALIDE` « Validé » (bon) ; `REJETE` « Rejeté » (neutre). Un code inconnu
s'affiche tel quel.

**Peu fiable** : un document dont le score existe et vaut moins de 60, sauf un illisible (déjà compté à part, score 0).
Un score absent s'affiche « non mesurée » et n'est jamais « peu fiable ». « Peu fiables à vérifier » : les peu fiables
encore en attente ou incomplets. Le seuil 60 est celui que propose le serveur pour le signalement.

**Liste** :

- Filtres : statut (« À vérifier » par défaut, c'est-à-dire en attente, incomplets et illisibles ; puis chaque statut ;
  « Tous »), « Seulement les peu fiables », client (`ChoixClient`, porté par l'adresse `?client=`, envoyé au serveur en
  `idClient`). Le statut et « peu fiables » se filtrent dans le navigateur : la même liste sert aux chiffres.
- « À vérifier » : le plus ancien d'abord (numéro croissant), comme une file ; sinon le plus récent d'abord.
- Colonnes : n° (lien vers la fiche), déposé le, client, type, fichier, confiance (nombre sur 100, et « Peu fiable »
  quand il l'est), statut. Sur téléphone : une carte par document.
- Pour qui a le droit : boutons « Déposer des documents » et « Essayer une lecture » ; cadre « Signaler les documents
  peu fiables ».

**Fiche** (`/documents?document=42`, la liste reste derrière comme sur les autres pages) :

- En-tête : document n°, type, statut ; client (lien `/clients?client=` avec `CONSULTER_CLIENTS`) ; prêt s'il y en a
  un (lien `/prets?pret=` avec `CONSULTER_PRETS`, sinon « prêt n° 12 ») ; déposé le ; nom du fichier ; bouton
  « Télécharger ».
- À gauche (au-dessus sur téléphone), le fichier : lu par `GET /api/documents/{id}/fichier` en blob ; une image
  s'affiche, un PDF s'ouvre dans un cadre, un autre type n'a que le téléchargement ; un fichier introuvable donne un
  message, le reste de la fiche s'affiche quand même.
- À droite :
  - **Confiance de la lecture** : le score sur 100, « Peu fiable » ou « Lecture fiable », ou « non mesurée ».
  - **Contrôle avec la fiche du client** (`GET /api/clients/{id}`, avec `CONSULTER_CLIENTS`) : nom, prénom, date de
    naissance ; pour chacun, la valeur lue, celle de la fiche, et « Concorde » ou « Diffère » ou « Non lu ». Nom et
    prénom se comparent sans tenir compte des majuscules, des accents, des espaces en trop ni des tirets. La date lue
    se comprend au format jour, mois, année sur quatre chiffres (séparateur « / », « . » ou « - ») ; sinon « À vérifier
    à l'œil ». La date de la fiche est `dateNaissanceCreation`.
  - **Champs reconnus** : montant, date, et les autres champs connus que le contrôle ne montre pas déjà.
  - **Autres champs** : les « Libellé : valeur » imprévus, tels quels.
  - **Texte lu** : replié par défaut, texte brut avec ses retours à la ligne.
  - Pour un incomplet : le rappel « un champ demandé n'a pas été trouvé » (le détail n'est rendu qu'au dépôt).
- **Décision** (`VERIFIER_DOCUMENTS`, document ni validé ni rejeté) : « Valider » avec confirmation (« la décision est
  définitive ») ; « Rejeter » ouvre une fenêtre avec un motif obligatoire (255 caractères au plus). Un document
  illisible peut être décidé comme les autres (l'agent a pu lire la pièce lui-même). Une fois décidé : « Validé le … »
  ou « Rejeté le … : motif », et « par le compte n° X » (le serveur ne donne que ce numéro). Un refus du serveur
  (« déjà validé ») s'affiche dans la fiche.

**Dépôt** (`VERIFIER_DOCUMENTS`, fenêtre) :

- Client (obligatoire, prérempli avec celui de l'adresse) ; numéro du prêt (facultatif, nombre : le Secrétariat n'a pas
  le droit de lister les prêts ; le serveur refuse un prêt d'un autre client) ; type de document (facultatif, texte,
  avec en suggestion les types déjà présents dans la liste ; « à défaut, celui lu sur le document ») ; champs à trouver
  (cases : nom, prénom, montant, date, date de naissance ; aucune cochée par défaut) ; fichiers (PNG, JPEG, TIFF ou
  PDF ; 1 à 20 ; 10 Mo en tout).
- Un fichier : `POST /api/documents/upload` (champ `file`). Plusieurs : `POST /api/documents/lot` (champ `fichiers`).
  Les autres paramètres : `idClient`, `idPret`, `typeDocument`, `requis` (« nom,prenom »), seulement s'ils sont remplis.
- Résultat dans la fenêtre : pour chaque fichier, le numéro du document (lien vers sa fiche), son statut et sa
  confiance, ou l'erreur qui l'a fait refuser ; pour un fichier seul, aussi les champs lus et les champs manquants (la
  réponse d'un lot ne les donne pas). La liste et les chiffres se rechargent.

**Essai de lecture** (`VERIFIER_DOCUMENTS`, fenêtre) : un fichier et les champs à trouver ;
`POST /api/documents/extraire` (champ `fichier`). Le serveur prend « nom, montant, date » quand `requis` est vide : ces
trois cases sont donc cochées au départ, et au moins une doit l'être. Résultat : confiance, champs reconnus, autres
champs, champs manquants, texte lu ; « rien n'a été enregistré ».

**Signaler les documents peu fiables** (`DETECTER_ANOMALIES`) : le cadre de la Supervision, sorti dans un composant que
les deux pages partagent (même comportement en Supervision). Seuil sur 100 (60 au départ) ;
`POST /api/dashboard/alertes/detecter-anomalies?seuil=` ; résultat : documents analysés, sous le seuil, nouvelles
alertes. Le texte dit que le serveur regarde tous les documents, décidés compris, et que les alertes se lisent en
Supervision.

## Navigation

- « Documents » dans la section « Banque au quotidien », après « Console de fraude » ; droit `CONSULTER_DOCUMENTS`.
- La fiche d'un client gagne le lien « Ses documents » (`/documents?client=…`) pour qui a `CONSULTER_DOCUMENTS`.
- Page d'accueil inchangée : le Secrétariat arrive toujours sur la Console de fraude.

## Laissé au constructeur

La mise en page exacte, les libellés secondaires, le découpage en composants, la taille des pages de la liste, le
composant de choix des fichiers, l'ordre des cadres de la fiche.

## Vérification

- Vitest : la page (chiffres, filtres, fiche, droits), le dépôt (un fichier, un lot, limites de taille et de nombre,
  refus d'un fichier), la décision (confirmation, motif obligatoire, refus du serveur), l'essai de lecture, le
  signalement partagé (et la Supervision toujours verte), les fonctions de comparaison avec la fiche du client.
- eslint, prettier, construction sans avertissement ; suite du serveur inchangée et verte.
- Parcours dans Edge, bureau et téléphone, sur une copie jetable de la base, avec des pièces fabriquées pour l'essai
  (une image nette, une image floue, un PDF numérique, un fichier abîmé) :
  - le Secrétariat dépose une pièce seule, puis un lot ; un incomplet, un illisible et un peu fiable apparaissent ;
  - il valide une pièce, en rejette une autre avec un motif, et la décision ne change plus ;
  - il signale les documents peu fiables ; l'administrateur voit les alertes en Supervision ;
  - les Engagements et l'administrateur lisent la page sans pouvoir déposer ni décider.
- `GUIDE_FRONTEND.md` : la page dans le tableau des pages et des fichiers, et une partie « Documents ».
