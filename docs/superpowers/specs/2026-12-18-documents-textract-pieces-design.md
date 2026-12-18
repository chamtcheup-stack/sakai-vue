# Textract, pièces exigées et prêt sur demande — conception

Date : 2026-12-18. Demande de l'utilisateur :

> « Implémente ce qui reste selon toi sauf le courriel qui prévient le client pour l'instant je veux qu'il le voie dans
> "Mes documents", et je veux qu'on utilise TEXTRACT à la place de tesseract, donc les algorithmes qui utilisent
> tesseract remplace par textract d'aws, corrige (un prêt est accordé uniquement lorsque la demande est accordée) »

« Ce qui reste » renvoie au constat du 2026-12-17 : rien ne relie les pièces au crédit, le revenu lu n'est pas
comparé au revenu déclaré, les dates d'expiration ne sont pas suivies, la lecture se fait pendant l'envoi, et
l'assistant ne garde pas trace des questions restées sans réponse.

## Ce qui est décidé par l'utilisateur

- La lecture des documents se fait avec Amazon Textract, comme dans le référentiel (#15 à #20) : Tesseract disparaît.
- Un prêt ne naît que d'une demande de prêt accordée : le prêt « sans demande » disparaît.
- Pas de courriel au client : il voit ses documents rejetés dans « Mes documents ». C'est déjà le cas : la liste montre
  le statut et le motif du rejet.

## Objectifs, non-objectifs, anti-objectifs

Objectifs : les six parties ci-dessous, avec leurs tests, les textes de l'assistant et le guide mis à jour.

Non-objectifs :
- aucun courriel ni SMS ;
- aucune suppression automatique de documents : la durée de conservation se règle dans S3 (règle de cycle de vie),
  par l'utilisateur ;
- l'assistant ne lit pas les pièces des clients : leurs données personnelles partiraient chez Bedrock ;
- Textract garde la détection de texte (`DetectDocumentText`, `StartDocumentTextDetection`) : les champs restent tirés
  du texte par `ExtracteurChamps`, sans `AnalyzeDocument` ni `AnalyzeID`.

Anti-objectifs (échec, même si tout marche) :
- un appel à AWS pendant les vérifications ;
- une règle qui casse l'import Mockaroo ou les données de démonstration ;
- un fichier ou un document perdu ;
- une donnée insérée dans sce_db par une migration.

## Approches

| Sujet | Retenue | Écartées |
|---|---|---|
| Lecture longue | Lecture en arrière-plan dans l'application, le site rafraîchit | Délais plus longs (un proxy coupe à 60 s) ; événement S3 et Lambda (infrastructure AWS en plus) |
| Pièces exigées | Une liste sur chaque produit, vide par défaut, réglée par les Engagements | Une liste unique dans le code (ne va pas au Microcrédit PME ni à l'immobilier) ; une table de règles (plus lourde) |
| Essais sans AWS | Un faux Textract (`app.ocr.provider=essai`), comme le faux Bedrock | Un simulacre seulement dans les tests : pas de parcours Edge possible |

## 1. Un prêt naît seulement d'une demande accordée

- Serveur : `POST /api/prets` et `PretService.creerPret` sont retirés. Le seul chemin reste
  `POST /api/demandes-pret/{id}/octroyer`, pour une demande En attente, par les Engagements. Après le retrait,
  `POST /api/prets` répond 405 (la lecture `GET /api/prets` reste).
- Les tests qui créaient un prêt par ce raccourci passent par une demande, puis son octroi (aide commune).
- Site : le bouton « Accorder un prêt sans demande » et sa fenêtre quittent la page « Prêts et échéances ».
- Les prêts déjà en base ne changent pas. L'import Mockaroo et la démonstration accordent déjà tous leurs prêts sur
  demande.

## 2. Textract à la place de Tesseract

- Le moteur de lecture par défaut est Textract (`app.ocr.provider=textract`, valeur par défaut).
- Images (PNG, JPEG, TIFF) et PDF d'une page : lecture directe (`DetectDocumentText`).
- PDF de plusieurs pages : lecture asynchrone depuis S3 (#15 `LancerExtractionTextract`, #16
  `AttendreResultatExtraction`), ce qui demande `app.s3.bucket`. Sans bucket, ce PDF est marqué Illisible avec la cause
  « un PDF de plusieurs pages se lit depuis Amazon S3 : réglez app.s3.bucket », et l'alerte technique part comme
  aujourd'hui.
- Stockage : S3 quand `app.s3.bucket` est réglé (#15 `UploaderVersS3`), dossier local sinon. Les fichiers déjà rangés
  en local restent lisibles.
- Essai sans AWS : `app.ocr.provider=essai` active un faux Textract. Il lit le texte écrit dans le champ « Description »
  d'une image PNG et, s'il existe, une confiance dans le champ « Confiance ». Tout autre fichier est Illisible. Les tests
  et les parcours Edge s'en servent.
- « Essayer une lecture » utilise le même moteur. Un PDF de plusieurs pages y est rangé un instant dans S3, lu, puis
  effacé.

## 3. Lecture en arrière-plan

- Nouveau statut « Lecture en cours » (`EN_LECTURE`).
- Un dépôt (un fichier ou un lot, par le Secrétariat ou par le client) fait les contrôles, range le fichier, enregistre
  le document « Lecture en cours » et répond aussitôt. Si l'enregistrement échoue, le fichier rangé est retiré (#19).
- La lecture passe dans une file : deux lectures à la fois par défaut (`app.documents.lecteurs`). Elle aboutit comme
  aujourd'hui à En attente, Incomplet ou Illisible ; un échec crée l'alerte technique (#15).
- Les champs demandés au dépôt sont gardés avec le document. Au démarrage, un document resté « Lecture en cours » est
  relu depuis son stockage.
- Un document en cours de lecture ne se valide ni ne se rejette.
- Site : les résultats d'un dépôt se mettent à jour tant que des fichiers sont lus (5 minutes au plus). La liste et la
  fiche se rafraîchissent tant qu'un document est en cours de lecture. Le client voit « Lecture en cours ».
- Tests : la file tourne sans fil séparé dans les tests (résultats immédiats). Un test dédié vérifie la file réelle et
  la reprise au démarrage.

## 4. Dates d'expiration

- Lecture : « Date d'expiration », « Expire le », « Valable jusqu'au » et « Date de validité » donnent le champ
  `date_expiration`. Il est reconnu avant la « date » générale.
- Le document garde la valeur lue et une date d'expiration. Cette date est préremplie quand la valeur lue se comprend
  (jj/mm/aaaa).
- Validation : la fenêtre montre cette date, modifiable. Elle est obligatoire pour une « Pièce d'identité ». Une date
  passée est refusée : « Cette pièce a expiré le … : rejetez-la avec le motif « document expiré ». »
- Affichage : « Expire le … » sur la fiche et dans la liste, et la marque « Expirée » une fois la date passée. Le client
  lit « Expirée le … : déposez une pièce à jour » dans « Mes documents ».

## 5. Revenu lu et revenu déclaré

- Lecture : « Net à payer », « Salaire net » et « Net payé » donnent le champ `salaire_net`.
- Fiche d'un « Bulletin de salaire » : une ligne « Revenu mensuel » compare le net lu au revenu mensuel de la fiche du
  client. Elle prend l'un des quatre états du contrôle actuel :
  - Concorde, si l'écart est de 10 % au plus ;
  - Diffère ;
  - Non lu ;
  - À vérifier à l'œil, si la fiche n'a pas de revenu.
- Rien n'est décidé tout seul : le Secrétariat valide, rejette ou fait corriger la fiche.

## 6. Pièces exigées par produit

- Chaque produit de prêt reçoit une liste de types de pièces exigées. Elle est **vide par défaut** : rien ne change pour
  les données existantes, l'import Mockaroo et la démonstration.
- Les Engagements (`GERER_PRODUITS`) la règlent dans « La SCE », avec « Ajouter un produit » et « Modifier » : les
  conditions et les pièces exigées, choisies parmi les six types proposés ou écrites. Il n'y a pas de suppression. Le
  droit `GERER_PRODUITS` a ainsi enfin sa page.
- Règle à l'octroi (éligibilité, #40 et #41) : pour chaque type exigé, le client doit avoir un document Validé de ce
  type, non expiré. Sinon, la demande n'est pas éligible : « Pièces manquantes : … ». Le bouton « Accorder le prêt »
  reste alors inactif, comme pour l'endettement.
- Fiche de la demande (Engagements) : le bloc d'éligibilité liste les pièces exigées, chacune avec son état :
  - Validée ;
  - En vérification (déposée, pas encore décidée) ;
  - Rejetée ;
  - Expirée ;
  - Manquante.
- « Mes documents » (client) : un bloc « Pièces demandées pour vos demandes de prêt » montre les mêmes états. Un bouton
  « Déposer » propose le type déjà rempli.
- Comparaison des types : sans tenir compte des majuscules, des accents ni des espaces.
- Une pièce validée sans date d'expiration (validée avant cette version) compte comme non expirée.
- Quand le client a plusieurs documents du même type, le meilleur état l'emporte, dans cet ordre : Validée, En
  vérification, Expirée, Rejetée.

## 7. Assistant

- Un droit nouveau, « Interroger l'assistant » (`INTERROGER_ASSISTANT`), est donné aux cinq rôles du personnel. Les
  Finances et la Communication reçoivent la page Assistant (onglet des questions). Les documents restent réservés
  (`CONSULTER_DOCUMENTS` inchangé).
- Questions sans réponse : quand la réponse est « Je ne trouve pas cette information… » ou qu'aucun texte n'existe, la
  question est gardée, avec sa date et le rôle, sans la personne. L'administrateur les lit dans « Textes de
  l'assistant » et peut les retirer. Seules les 500 dernières sont gardées.

## 8. « Mes documents » (client)

En haut de la page, trois rappels :
- les documents rejetés, avec leur motif ;
- les documents expirés ;
- les pièces demandées pour ses demandes en attente.

## 9. Textes de l'assistant, guide, vérification

- Les textes 01, 02, 03, 06 et 09 suivent ces changements. Les phrases repères et les tests (JUnit, Vitest) aussi.
- Guide : parties 14 (crédit), 15 (documents) et 18 (assistant), plus l'installation (Textract, S3, droits IAM).
- Parcours Edge sur une copie jetable, avec le faux Textract et le faux Bedrock : aucun appel à AWS.

## Migration V8 (aucune donnée insérée)

- `produits_pret.pieces_exigees` ;
- `documents.date_expiration`, `documents.date_expiration_extraite`, `documents.salaire_net_extrait`,
  `documents.champs_requis` ;
- table `questions_assistant`.

Flyway l'applique à sce_db au prochain démarrage de l'application, comme V6 et V7.

## Suppressions (accord demandé, règle de l'utilisateur)

Le serveur n'est pas sous git : chaque élément retiré est d'abord copié dans `archives/2026-12-18/` à la racine du
projet, et l'inventaire avant et après le prouve.

| Élément | Où il va |
|---|---|
| `extraction/TesseractOcrService.java` | `archives/2026-12-18/` ; remplacé par Textract et le faux Textract |
| `tessdata/` (fra, eng : 5,1 Mo) | déplacé dans `archives/2026-12-18/tessdata/` |
| Dépendances tess4j et PDFBox du `pom.xml` | copie du `pom.xml` d'avant dans l'archive |
| `PretService.creerPret`, `POST /api/prets` | leur code dans `archives/2026-12-18/pret-direct.txt` |
| Site : `components/credit/PretSansDemande.vue` | supprimé ; il reste dans git (commit `907692a`) |

## À faire par l'utilisateur, côté AWS

- Textract demande un compte AWS payant (le Free plan n'y a pas accès, d'après le code).
- Un bucket S3 dans la région du serveur (eu-west-1), par exemple `sce-documents-bancaires-2026`, le nom de l'ancien
  code. Il se met ensuite dans `app.s3.bucket`.
- Droits IAM : `textract:DetectDocumentText`, `textract:StartDocumentTextDetection`,
  `textract:GetDocumentTextDetection`, `s3:PutObject`, `s3:GetObject` et `s3:DeleteObject` sur ce bucket.

## Choix faits par moi, à vérifier

1. L'assistant s'ouvre aux Finances et à la Communication (partie 7).
2. La date d'expiration n'est obligatoire que pour une « Pièce d'identité ».
3. Le revenu concorde quand l'écart est de 10 % au plus.
4. Les pièces exigées sont vides par défaut : ce sont les Engagements qui les règlent.
5. Les questions sans réponse : les 500 dernières, sans l'identité de la personne.
6. Deux lectures de documents à la fois.
7. `libelles.js`, `FichePret.vue` et `FormulaireGarantie.vue` redeviennent modifiables. On n'y touchait pas parce qu'ils
   n'étaient pas commités, et ils le sont depuis `a70c191`.
