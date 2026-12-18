# Textract, pièces exigées et prêt sur demande — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Textract remplace Tesseract, la lecture passe en arrière-plan, les pièces exigées par produit conditionnent
l'octroi, les dates d'expiration et le revenu lu sont contrôlés, le prêt direct disparaît, l'assistant s'ouvre à tout
le personnel et garde les questions restées sans réponse.

**Architecture:** Serveur Spring Boot (hors git) : une migration V8 sans donnée et un service de lecture en file.
S'y ajoutent un service des pièces exigées (utilisé par l'éligibilité #40 et #41), un faux Textract pour les essais
et un droit nouveau. Site Vue 3 (dépôt git, branche master, commits par l'utilisateur) : libellés, attente des
lectures, fenêtre de validation avec la date d'expiration, édition des produits dans « La SCE », rappels de « Mes
documents », questions sans réponse.

**Tech Stack:** Java 21, Spring Boot 4.1.3, Flyway, JPA, SDK AWS v2 (Textract, S3), JUnit 5 ; Vue 3, PrimeVue, Vitest.

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-18-documents-textract-pieces-design.md`

## Global Constraints

- Aucun appel à AWS pendant les vérifications : faux Textract (`app.ocr.provider=essai`), faux Bedrock (`app.rag.provider=essai`).
- Jamais sce_db ni le port 5432 : tests sur la copie `scratchpad/srv4` (H2), parcours sur une base jetable (port 55433).
- Tests serveur : `bash $S/outils/tester-srv4.sh <nom> [Classe,Classe#méthode]` (`$S` = scratchpad) ; site : `npx vitest run … --maxWorkers=2 --minWorkers=1`, `npx eslint`, `npx prettier --check`.
- Pas de commit : l'utilisateur commite. Pas de branche (master propre, il commite lui-même).
- Tout en français, en « vous » ; jamais « banque » pour la SCE (« Relevé bancaire » permis).
- Suppressions : seulement celles de la spec. Serveur : copie dans `archives/2026-12-18/` d'abord, puis inventaire avant/après (`cmp`).
- Les contrôleurs passent par les services ; aucune donnée insérée par une migration.
- Secrets jamais affichés (lire les scripts d'essai par `lire-masque.py`, recopier les lignes d'identifiants par programme).
- Toute marque VS Code compte, avertissements compris.

## Review Focus

1. Le serveur redémarre pendant qu'un document est « Lecture en cours » : il est relu au démarrage (Tâche 3).
2. Un PDF de plusieurs pages sans bucket S3 : Illisible, avec une cause qui dit quoi régler (Tâche 2).
3. Un type de pièce écrit autrement (« PIÈCE D’IDENTITÉ », « piece d'identite ») : il compte quand même (Tâche 5).
4. Un produit modifié avec un minimum plus grand que le maximum, ou un taux nul : refus clair (Tâche 5).
5. La validation d'une pièce d'identité sans date d'expiration, ou avec une date passée : refus clair (Tâche 4).

---

### Task 1: Un prêt naît seulement d'une demande accordée

**Files:**
- Modify: `src/main/java/com/example/demo/controller/PretController.java` (retirer `createPret`),
  `service/PretService.java` (retirer `creerPret`), `security/SecurityConfig.java` (retirer la règle `POST /api/prets`).
- Modify (tests) : `integration/BaseIntegration.java`, `CreditPagesIntegrationTest`, `GarantiesIntegrationTest`,
  `RelancesIntegrationTest`, `BaseDeDonneesIntegrationTest`, `MatriceDroitsIntegrationTest`, `service/OctroiPretTest`.
- Create: `src/test/java/com/example/demo/integration/PretSurDemandeIntegrationTest.java`.
- Create: `archives/2026-12-18/pret-direct.txt` (code retiré : méthode du service, méthode du contrôleur, règle de sécurité).
- Site — Modify : `src/views/Prets.vue`, `src/views/Prets.spec.js` ; Delete : `src/components/credit/PretSansDemande.vue`.

**Interfaces:**
- Produces: `BaseIntegration.accorderPretSurDemande(ClientCree client, long idCompte, String montant, int dureeMois) : long`
  (la cliente dépose la demande par `POST /api/demandes-pret`, les Engagements l'octroient sur `idCompte` ; rend `idPret`).

- [ ] **Step 1: Tests qui échouent**
  - `PretSurDemandeIntegrationTest.pretDirectRefuse` : `POST /api/prets` par les Engagements (corps d'un prêt direct
    valable) → 403, et le nombre de prêts du client reste 0.
  - `Prets.spec.js` : « Engagements : aucun bouton « Accorder un prêt sans demande » » → `bouton('Accorder un prêt sans demande')` vaut `undefined`.
- [ ] **Step 2: Lancer** : `tester-srv4.sh t1a PretSurDemandeIntegrationTest` → FAIL (201 au lieu de 403) ;
  `npx vitest run src/views/Prets.spec.js` → FAIL (bouton présent).
- [ ] **Step 3: Archiver puis retirer** : copier les trois morceaux dans `archives/2026-12-18/pret-direct.txt`. Retirer ensuite
  `PretService.creerPret`, `PretController.createPret` (et ses imports devenus inutiles) et la ligne 169 de `SecurityConfig`.
  Dans le site, retirer l'import, le `ref` `sansDemande`, le bouton et `<PretSansDemande>` de `Prets.vue`, et la phrase « les
  Engagements accordent un prêt sans demande » de son commentaire. Supprimer `PretSansDemande.vue`.
- [ ] **Step 4: Adapter les tests** : `accorderPretSurDemande` remplace `pretSansDemande` (CreditPages), `pretEnCours` (Garanties),
  `pretAccorde` (Relances) et l'usage de BaseDeDonnees. Les vérifications de refus d'un prêt direct (CreditPages, lignes 76 à
  81) disparaissent : `PretsIntegrationTest` couvre déjà ces refus par une demande. Dans `MatriceDroitsIntegrationTest`,
  retirer `"POST /api/prets"`. Dans `OctroiPretTest`, retirer le test qui appelle `creerPret`. Dans `Prets.spec.js`, retirer
  les tests du prêt direct (lignes 354 à 410) et garder le test du Step 1.
- [ ] **Step 5: Lancer** : `tester-srv4.sh t1 PretSurDemandeIntegrationTest,CreditPagesIntegrationTest,GarantiesIntegrationTest,RelancesIntegrationTest,BaseDeDonneesIntegrationTest,MatriceDroitsIntegrationTest,OctroiPretTest,PretsIntegrationTest`
  → tout vert ; `npx vitest run src/views/Prets.spec.js` → vert ; `grep -rn "creerPret\|PretSansDemande" src` (serveur et site) → rien.
- [ ] **Step 6: Registre** : inventaire (fichier supprimé, morceaux archivés, `cmp` de l'archive contre le texte retiré).

### Task 2: Textract à la place de Tesseract, et le faux Textract des essais

**Files:**
- Create: `src/main/java/com/example/demo/extraction/FauxTextractService.java`,
  `src/main/java/com/example/demo/extraction/EssaiLectureService.java`,
  `src/test/java/com/example/demo/extraction/PngEssai.java`, `src/test/java/com/example/demo/extraction/FauxTextractServiceTest.java`,
  `src/test/java/com/example/demo/extraction/EssaiLectureTest.java`.
- Modify: `extraction/ExtractionDocumentController.java`, `extraction/TextractOcrService.java`, `extraction/OcrService.java` (commentaire), `extraction/ExtracteurChamps.java`
  (commentaire), `pom.xml`, `application.properties`, `integration/ApplicationSurH2.java`, `integration/DocumentsIntegrationTest.java`,
  `config/CheminsApplicationTest.java`, `extraction/TextractAsynchroneTest.java`.
- Move: `extraction/TesseractOcrService.java` → `archives/2026-12-18/TesseractOcrService.java` ; `tessdata/` →
  `archives/2026-12-18/tessdata/` ; copie de `pom.xml` → `archives/2026-12-18/pom.avant.xml`.

**Interfaces:**
- Produces: `FauxTextractService implements OcrService`, actif avec `app.ocr.provider=essai`. Il lit les morceaux PNG
  `iTXt` (UTF-8) ou `tEXt` (Latin-1) de mot-clé `Description` (le texte) et `Confiance` (un nombre ; 95.0 par défaut). Tout
  autre fichier, ou un PNG sans `Description`, lève `IllegalStateException("faux Textract : aucun texte d'essai dans ce fichier")`.
- Produces: `PngEssai.image(String... lignes) : byte[]` (une image PNG qui porte aussi ces lignes en `Description`),
  `PngEssai.avecTexte(byte[] png, String texte, Double confiance) : byte[]`.
- Produces: `TextractOcrService` actif par défaut (`havingValue = "textract", matchIfMissing = true`) ; constante
  `TextractOcrService.PDF_SANS_S3 = "un PDF de plusieurs pages se lit depuis Amazon S3 : réglez app.s3.bucket"`.

- [ ] **Step 1: Tests qui échouent**
  - `FauxTextractServiceTest` : `litLaDescriptionDuPng` (texte « Nom : Ondoa\nMontant : 250 000 FCFA », confiance 95.0) ;
    `litLaConfiance` (« Confiance » 41.5 → 41.5) ; `refuseUnPngSansTexte` et `refuseUnPdf` (message ci-dessus) ;
    `accepteLesAccents` (iTXt « Pièce d’identité »).
  - `TextractAsynchroneTest.pdfDePlusieursPagesSansS3_causeExplicite` : client simulé qui lève `UnsupportedDocumentException`
    pour un `.pdf` sans `s3://` → `IllegalStateException` dont le message contient `PDF_SANS_S3`.
  - `EssaiLectureTest` (stockage et traitement simulés) : `essaiDUnPdf_rangeLitPuisEfface` (le PDF est rangé, lu avec son
    emplacement, puis effacé) ; `essaiDUnPdf_effaceMemeEnCasDEchec` ; `essaiDUneImage_neRangeRien`.
- [ ] **Step 2: Lancer** : `tester-srv4.sh t2a FauxTextractServiceTest,TextractAsynchroneTest` → FAIL (classe absente, message autre).
- [ ] **Step 3: Implémenter** : `FauxTextractService` (lecture des morceaux PNG : signature, longueur, type, données, CRC ignoré).
  Dans `TextractOcrService`, intercepter `UnsupportedDocumentException` pour un PDF hors S3 → `PDF_SANS_S3`, et mettre la
  condition sur `textract`, `matchIfMissing = true`. « Essayer une lecture » (`POST /api/documents/extraire`) passe par une
  méthode de service `EssaiLectureService.essayer(byte[] contenu, String nomFichier, List<String> champsRequis)`. Pour un PDF,
  elle range le fichier (`StockageDocumentService.stocker`), le lit avec son emplacement, puis l'efface dans un `finally` ; une
  image est lue directement. Le contrôleur ne touche plus au traitement lui-même. Archiver `TesseractOcrService.java`, `tessdata/` et `pom.xml`, puis
  retirer du `pom.xml` les dépendances tess4j et PDFBox si `grep -rn "pdfbox\|tess4j" src/main/java` ne trouve plus rien.
  Dans `application.properties`, retirer `app.ocr.tessdata-path` et réécrire les commentaires 78 à 85 : Textract par défaut,
  `essai` pour les essais, S3 pour les PDF de plusieurs pages, droits IAM. `ApplicationSurH2` passe à
  `app.ocr.provider=essai`. `DocumentsIntegrationTest.image(...)` délègue à `PngEssai.image`. `CheminsApplicationTest` prend
  `documents-stockes` comme exemple de dossier à la place de `tessdata`.
- [ ] **Step 4: Lancer** : `tester-srv4.sh t2 FauxTextractServiceTest,TextractAsynchroneTest,DocumentsIntegrationTest,CheminsApplicationTest,ExtracteurChampsTest`
  → vert ; `grep -rni "tesseract\|tessdata\|tess4j" src pom.xml` → seulement l'archive (hors `src`).

### Task 3: Migration V8 et lecture en arrière-plan

**Files:**
- Create: `src/main/resources/db/migration/commun/V8__documents_textract_pieces.sql`,
  `src/main/java/com/example/demo/service/LectureDocumentsService.java`,
  `src/test/java/com/example/demo/service/LectureDocumentsServiceTest.java`.
- Modify: `model/Document.java`, `dto/DocumentDTO.java`, `service/DocumentService.java`, `controller/DocumentController.java`
  (rien sur les routes), `integration/ApplicationSurH2.java` (`app.documents.lecteurs=0`), `service/AnnulationDocumentTest`,
  `service/DocumentsVerificationTest`, `integration/DocumentsIntegrationTest`.
- Site — Modify : `service/libelles.js`, `service/documents.js`, `components/documents/DepotDocuments.vue`,
  `views/Documents.vue`, `components/documents/FicheDocument.vue`, `components/client/DepotClient.vue`, et leurs `*.spec.js`.

**Interfaces:**
- V8 crée : `produits_pret.pieces_exigees text` ; `documents.date_expiration date`, `documents.date_expiration_extraite
  varchar(255)`, `documents.salaire_net_extrait varchar(255)`, `documents.champs_requis varchar(255)` ; la table
  `questions_assistant (id_question bigint generated by default as identity, question text not null,
  date_question timestamp(6) not null, role varchar(50), primary key (id_question))`.
- Produces: `DocumentService.STATUT_EN_LECTURE = "EN_LECTURE"` ; `Document.champsRequis` (String, « nom,montant ») ;
  `DocumentDTO` gagne `List<String> champsRequis` et `List<String> champsManquants` (champs demandés absents des champs lus).
- Produces: `LectureDocumentsService.planifier(Long idDocument, byte[] contenu) : void` (met la lecture en file) ;
  `lire(Long idDocument, byte[] contenu) : void` (lit, met à jour statut, champs et score ; un échec donne `ECHEC_LECTURE`, un
  score de 0 et l'alerte `TYPE_EXTRACTION_ECHOUEE`) ; `reprendre() : int` (au démarrage, `ApplicationReadyEvent` : relit
  depuis le stockage chaque document `EN_LECTURE`). File : `app.documents.lecteurs` (2 par défaut ; 0 = lecture sur place).
- Site : `libelles.js` `EN_LECTURE: { libelle: 'Lecture en cours', niveau: … }` (le niveau neutre ou d'information que
  `Statut.vue` connaît) ; `documents.js` `enLecture(document) : boolean` et
  `attendreLectures(ids, lire, { intervalle = 2000, delai = 300_000 } = {}) : Promise<Map<id, document>>`. Les documents
  encore en lecture au bout du délai sont rendus tels quels.

- [ ] **Step 1: Tests qui échouent**
  - `LectureDocumentsServiceTest` (dépôts simulés) : `lire_metEnAttenteAvecLesChamps` ; `lire_champManquant_incomplet` ;
    `lire_echec_illisibleEtAlerte` ; `reprendre_relitLesDocumentsEnLecture` (deux documents `EN_LECTURE`, le stockage rend leurs
    octets → `reprendre()` vaut 2 et chacun change de statut).
  - `DocumentsVerificationTest.decisionRefuseePendantLaLecture` : valider un document `EN_LECTURE` → `ValidationException`
    « Le document n°… est en cours de lecture : réessayez dans un instant. »
  - `DocumentsIntegrationTest.depotRepondAvantLaLecture` : avec une file réelle (`LectureDocumentsService` construit avec 1
    lecteur), le dépôt rend `EN_LECTURE` ; quelques instants plus tard, le document est `EN_ATTENTE`.
  - Vitest `documents.spec.js` : `attendreLectures` (minuteurs simulés : relit jusqu'au statut final ; s'arrête au délai) ;
    `chiffresDocuments` compte `EN_LECTURE`. `DepotDocuments.spec.js` : une ligne « Lecture en cours » devient « En attente »
    sans recharger. `FicheDocument.spec.js` : en lecture, les boutons Valider et Rejeter sont absents et le message « Lecture
    en cours » s'affiche.
- [ ] **Step 2: Lancer** : `tester-srv4.sh t3a LectureDocumentsServiceTest,DocumentsVerificationTest,DocumentsIntegrationTest` → FAIL ;
  Vitest des quatre fichiers → FAIL.
- [ ] **Step 3: Implémenter**. `DocumentService.enregistrer` fait les contrôles et le stockage, enregistre
  `EN_LECTURE` avec `champsRequis`, appelle `planifier`, puis relit le document pour sa réponse : immédiate avec 0 lecteur,
  `EN_LECTURE` sinon. La pile #19 défait encore le stockage si l'enregistrement échoue. `valider` et `rejeter` refusent
  `EN_LECTURE`. Les constructeurs des tests unitaires reçoivent `LectureDocumentsService` à la place de
  `TraitementDocumentService`. Site : la liste et la fiche se rafraîchissent toutes les 5 s tant qu'un document est en
  lecture. Le dépôt utilise `attendreLectures`. Le client voit « Lecture en cours ».
- [ ] **Step 4: Lancer** : mêmes commandes → vert ; plus `tester-srv4.sh t3 DocumentsIntegrationTest,AnnulationDocumentTest,DocumentsVerificationTest,ImportMockarooIntegrationTest,DonneesDemonstrationIntegrationTest`
  → vert (V8 passe sur H2).

### Task 4: Dates d'expiration et revenu lu

**Files:**
- Create: `src/main/java/com/example/demo/extraction/DatesLues.java`, `src/main/java/com/example/demo/service/TypesPieces.java`,
  `src/test/java/com/example/demo/extraction/DatesLuesTest.java`.
- Modify: `extraction/ExtracteurChamps.java`, `model/Document.java`, `dto/DocumentDTO.java`, `service/DocumentService.java`,
  `controller/DocumentController.java`, `extraction/ExtracteurChampsTest.java`, `service/DocumentsVerificationTest.java`.
- Site — Modify : `service/documents.js`, `components/documents/FicheDocument.vue`, `components/documents/ChampsLus.vue`,
  `views/Documents.vue`, `views/MesDocuments.vue`, `components/client/MonDocument.vue`, et leurs specs.

**Interfaces:**
- Produces: clés `date_expiration` (« Date d'expiration », « Expire le », « Valable jusqu'au », « Date de validité » :
  libellé contenant `expir`, `valable` ou `validite`, reconnu avant `date`) et `salaire_net` (libellé contenant `net` et
  `payer`, `paye` ou `salaire`, reconnu avant `montant`).
- Produces: `DatesLues.lire(String texte) : Optional<LocalDate>` (jj/mm/aaaa, jj.mm.aaaa, jj-mm-aaaa ; aa → 20aa).
  `TypesPieces.cle(String type) : String` (minuscules, sans accents, ’ → ', espaces réduits).
  `TypesPieces.PIECE_IDENTITE = "Pièce d'identité"`.
- Produces: `Document.dateExpiration` (LocalDate, préremplie depuis la valeur lue), `dateExpirationExtraite`,
  `salaireNetExtrait` ; `DocumentDTO.dateExpiration`, présente aussi pour le client ; champs connus `date_expiration` et
  `salaire_net`.
- Produces: `POST /api/documents/{id}/valider` avec le corps facultatif `{"dateExpiration": "aaaa-mm-jj"}` →
  `DocumentService.valider(Long idDocument, LocalDate dateExpiration, Long idUtilisateur)`. Une pièce d'identité sans date
  donne le refus `dateExpiration` « La date d'expiration d'une pièce d'identité est obligatoire. ». Une date passée donne le
  refus `dateExpiration` « Cette pièce a expiré le jj/mm/aaaa : rejetez-la avec le motif « document expiré ». ».
- Site : `documents.js` `expiree(document, aujourdhui = new Date()) : boolean`, `lireMontant(texte) : number | null`,
  `controleClient(champsConnus, client, typeDocument)`. Pour un bulletin de salaire, ce dernier ajoute
  `{ champ: 'salaire_net', libelle: 'Revenu mensuel', lu, fiche, etat }` (Concorde à 10 % près).

- [ ] **Step 1: Tests qui échouent**
  - `ExtracteurChampsTest` : « Date d'expiration : 12/05/2031 » → `date_expiration` (et pas `date`) ; « Net à payer : 250 000 FCFA »
    → `salaire_net` (et pas `montant`) ; « Salaire de base : 300 000 FCFA » ne donne pas `salaire_net`.
  - `DatesLuesTest` : « 12/05/2031 », « 12.05.2031 », « 12-05-31 » → 2031-05-12 ; « 31/02/2031 » et « bientôt » → vide.
  - `DocumentsVerificationTest` : `pieceIdentiteSansDate_refusee`, `pieceIdentiteExpiree_refusee`,
    `pieceIdentiteAvecDate_validee` (date gardée), `autreTypeSansDate_validee`.
  - Vitest : `controleClient` (bulletin, net 245 000 contre 250 000 → Concorde ; 200 000 → Diffère ; fiche sans revenu → À
    vérifier à l'œil ; rien lu → Non lu ; autre type → pas de ligne revenu) ; `lireMontant` (« 250 000 FCFA », « 250.000 »,
    « 1 250 000,50 ») ; `expiree`. `FicheDocument.spec.js` : la validation d'une pièce d'identité ouvre la fenêtre avec la date
    préremplie, envoie `{ dateExpiration }` et affiche un refus sous le champ. `MesDocuments.spec.js` : « Expirée le … ».
- [ ] **Step 2: Lancer** → FAIL (clés inconnues, méthodes absentes).
- [ ] **Step 3: Implémenter** (colonnes de V8, déjà créées en Tâche 3).
- [ ] **Step 4: Lancer** : `tester-srv4.sh t4 ExtracteurChampsTest,DatesLuesTest,DocumentsVerificationTest,DocumentsIntegrationTest` → vert ; Vitest des fichiers touchés → vert.

### Task 5: Pièces exigées par produit

**Files:**
- Create: `src/main/java/com/example/demo/service/PiecesExigeesService.java`,
  `src/main/java/com/example/demo/model/ListeTextesConverter.java`,
  `src/test/java/com/example/demo/service/PiecesExigeesServiceTest.java`,
  `src/test/java/com/example/demo/integration/PiecesExigeesIntegrationTest.java`.
- Modify: `model/ProduitPret.java`, `service/ProduitPretService.java`, `service/PretService.java`, `dto/ResultatEligibilite.java`,
  `controller/DemandePretController.java`, `service/DemandePretService.java`, `security/SecurityConfig.java`,
  `service/PresentationService.java` (et son DTO), `integration/MatriceDroitsIntegrationTest.java`, les tests qui construisent
  `PretService` à la main.
- Site — Create : `src/components/sce/FormulaireProduit.vue` (+ spec). Modify : `views/LaSce.vue`, `service/libelles.js`,
  `components/credit/FicheDemande.vue`, et leurs specs.

**Interfaces:**
- Produces: `ProduitPret.piecesExigees : List<String>` (colonne `pieces_exigees`, JSON, vide par défaut).
  `ProduitPretService` (avantCreation et avantModification) refuse les cas suivants :
  - nom absent, de plus de 255 caractères ou déjà pris (casse ignorée) ;
  - taux nul, négatif ou supérieur à 100 ;
  - durée minimale sous 1 mois, durée maximale au-delà de 360 mois, ou minimum plus grand que le maximum ;
  - montant minimal nul ou négatif, ou minimum plus grand que le maximum ;
  - pièces vides, en double (selon `TypesPieces.cle`), de plus de 255 caractères, ou au nombre de plus de 10.

  Chaque refus est une `ValidationException.surChamp` en français.
- Produces: `PiecesExigeesService.etatDesPieces(Long idClient, List<String> typesExiges) : List<EtatPiece>` ;
  `verifier(Long idClient, ProduitPret produit) : void`. Ce dernier lève `IllegalStateException("Pièces exigées non validées :
  Pièce d'identité (expirée), Bulletin de salaire (manquante).")`.
  `record EtatPiece(String typePiece, String etat, Long idDocument, LocalDate dateExpiration)` ; états `VALIDEE`,
  `EN_VERIFICATION`, `EXPIREE`, `REJETEE`, `MANQUANTE`. Le meilleur état l'emporte dans cet ordre ; une pièce validée sans
  date compte comme non expirée.
- Produces: `PretService.verifierEligibilite` appelle `pieces.verifier` en dernier ; `ResultatEligibilite` gagne
  `List<EtatPiece> pieces`.
- Produces: `GET /api/demandes-pret/{id}/pieces` → `List<EtatPiece>`, pour le client propriétaire de la demande (404 pour les
  autres) ou `CONSULTER_DEMANDES`, via `DemandePretService.piecesDeLaDemande(Long idDemande, Authentication a)`. Règle de
  sécurité placée avant `GET /api/demandes-pret/*`.
- Produces: la présentation (« La SCE ») donne `piecesExigees` pour chaque produit.
- Site : `libelles.js` `etatPiece(code)` (Validée, En vérification, Expirée, Rejetée, Manquante) ; `FormulaireProduit.vue`
  (props `produit` ou `null`, événement `enregistre` ; pièces : les six types de `TYPES_PIECES_CLIENT`, ou un type écrit).

- [ ] **Step 1: Tests qui échouent**
  - `PiecesExigeesServiceTest` : `aucunePieceExigee_rienAVerifier` ; `pieceValidee` ; `pieceExpiree` ; `pieceEnVerification`
    (`EN_ATTENTE` et `EN_LECTURE`) ; `pieceRejetee` ; `pieceManquante` ; `meilleurEtatLEmporte` (une validée et une rejetée →
    `VALIDEE`) ; `typeEcritAutrement_compteQuandMeme` (« PIÈCE D’IDENTITÉ » exigée, document « piece d'identite ») ;
    `verifier_messageListeLesPieces`.
  - `PiecesExigeesIntegrationTest` :
    - un produit modifié par les Engagements exige « Pièce d'identité » ; une demande est alors refusée à l'octroi (400,
      message ci-dessus) et non éligible ;
    - le Secrétariat dépose et valide la pièce (date d'expiration à venir) ; l'octroi passe ensuite (201) ;
    - `GET …/pieces` : le client propriétaire reçoit 200, un autre client 404, la Communication 403 ;
    - `produitInvalide_refuse` : minimum plus grand que le maximum, taux à 0 → 400 sur le bon champ.
  - Vitest : `FormulaireProduit.spec.js` (création, modification, pièce écrite, refus serveur sous le champ) ;
    `LaSce.spec.js` (boutons « Ajouter un produit » et « Modifier » pour `GERER_PRODUITS` seulement ; colonne « Pièces
    exigées ») ; `FicheDemande.spec.js` (liste des pièces avec leur état ; bouton « Accorder le prêt » inactif si une pièce
    manque).
- [ ] **Step 2: Lancer** → FAIL.
- [ ] **Step 3: Implémenter** ; `MatriceDroitsIntegrationTest` gagne `"GET /api/demandes-pret/{id}/pieces"` →
  `Set.of(ADMIN, ENG, FIN, SEC, CLIENT)`.
- [ ] **Step 4: Lancer** : `tester-srv4.sh t5 PiecesExigeesServiceTest,PiecesExigeesIntegrationTest,MatriceDroitsIntegrationTest,PretsIntegrationTest,OctroiPretTest,DecisionDemandeEtPretTest,PretServiceTest,ImportMockarooIntegrationTest,DonneesDemonstrationIntegrationTest,PresentationIntegrationTest`
  → vert (l'import et la démonstration passent : produits sans pièces) ; Vitest des fichiers touchés → vert.

### Task 6: « Mes documents » du client

**Files:** Modify : `src/views/MesDocuments.vue`, `src/components/client/DepotClient.vue`, `src/service/espaceClient.js`
et leurs specs.

**Interfaces:**
- Consumes: `GET /api/demandes-pret?statut=EN_ATTENTE` et `GET /api/demandes-pret/{id}/pieces` (Tâche 5) ; `etatPiece` ;
  `expiree` (Tâche 4).
- Produces: `espaceClient.js` `chargerPiecesDemandees() : Promise<Array<{ demande, pieces }>>` ; prop `typeInitial` de
  `DepotClient.vue`.

- [ ] **Step 1: Tests qui échouent** (`MesDocuments.spec.js`), un bloc « À faire » en haut de la page :
  - un document rejeté avec son motif ;
  - un document expiré : « Expirée le … : déposez une pièce à jour » ;
  - pour chaque demande en attente, ses pièces non validées, avec un bouton « Déposer » qui ouvre le dépôt sur ce type ;
  - rien d'affiché quand il n'y a rien à faire.

  `DepotClient.spec.js` : `typeInitial` préremplit le type.
- [ ] **Step 2: Lancer** → FAIL. **Step 3: Implémenter.** **Step 4: Lancer** → vert.

### Task 7: Assistant — accès de tout le personnel, questions sans réponse

**Files:**
- Create: `rag/QuestionAssistant.java`, `rag/QuestionAssistantRepository.java`, `rag/QuestionsSansReponseService.java`,
  `src/test/java/com/example/demo/rag/QuestionsSansReponseServiceTest.java`.
- Modify: `security/UtilisateurAutorise.java`, `security/SecurityConfig.java`, `rag/RagPipelineService.java`,
  `rag/RagController.java`, `rag/RagPipelineServiceTest.java`, `integration/AssistantIntegrationTest.java`,
  `integration/MatriceDroitsIntegrationTest.java`.
- Site — Modify : `src/navigation.js`, `src/views/Assistant.vue`, `src/service/assistant.js`,
  `src/components/assistant/TextesAssistant.vue`, et leurs specs.

**Interfaces:**
- Produces: `UtilisateurAutorise.INTERROGER_ASSISTANT`, donné aux cinq rôles du personnel. Règles : `/api/rag/textes/**` et
  `/api/rag/questions-sans-reponse/**` → `GERER_ASSISTANT` ; `/api/rag/**` → `INTERROGER_ASSISTANT`.
- Produces: `QuestionsSansReponseService.noter(String question, String role) : void` (question coupée à 1 000 caractères ;
  au-delà de `MAX = 500`, les plus anciennes partent), `lister() : List<QuestionAssistant>` (la plus récente d'abord),
  `retirer(Long id) : void` (404 si absente).
- Produces: `RagPipelineService.repondre(String question, String role)`. La question est notée quand aucun texte n'existe, ou
  quand la réponse commence par « Je ne trouve pas cette information ». `RagController` passe le rôle (l'autorité `ROLE_…` de
  l'appelant) et expose `GET /api/rag/questions-sans-reponse` et `DELETE /api/rag/questions-sans-reponse/{id}` (204).
- Site : page Assistant `droits: ['INTERROGER_ASSISTANT']` ; onglet question `droit: 'INTERROGER_ASSISTANT'` ;
  `assistant.js` `questionsSansReponse()`, `retirerQuestion(id)`. `TextesAssistant.vue` gagne une section « Questions restées
  sans réponse » (date, rôle, question, bouton « Retirer »).

- [ ] **Step 1: Tests qui échouent** :
  - `QuestionsSansReponseServiceTest` : `noter_puisLister` ; `garderLes500Dernieres` ; `retirer` ;
    `questionTropLongue_coupee` ;
  - `RagPipelineServiceTest` : `reponseSansInformation_estNotee`, `reponseNormale_nEstPasNotee`, `aucunTexte_estNotee` ;
  - `AssistantIntegrationTest` : les Finances et la Communication posent une question (200) ; les questions sans réponse
    s'affichent pour l'administrateur (200) et sont refusées aux autres (403) ;
  - `MatriceDroitsIntegrationTest` : `POST /api/rag/question` → `Set.of(ADMIN, ENG, FIN, SEC, COM)` ; les deux routes
    nouvelles → `Set.of(ADMIN)` ;
  - Vitest : `navigation.spec.js` (Finances et Communication voient « Assistant ») ; `Assistant.spec.js` (onglets selon les
    droits) ; `TextesAssistant.spec.js` (la section, le bouton « Retirer »).
- [ ] **Step 2: Lancer** → FAIL. **Step 3: Implémenter.** **Step 4: Lancer** : `tester-srv4.sh t7 QuestionsSansReponseServiceTest,RagPipelineServiceTest,AssistantIntegrationTest,MatriceDroitsIntegrationTest` → vert ; Vitest → vert.

### Task 8: Textes de l'assistant, guide

**Files:** Modify : `src/main/resources/textes-assistant/01, 02, 03, 06, 09`,
`src/test/java/com/example/demo/rag/TextesAssistantTest.java`, `frontend-bancaire/src/textesAssistant.spec.js`,
`GUIDE_FRONTEND.md`.

- [ ] **Step 1: Tests d'abord**. Les phrases repères attendues changent avec leurs sources :
  - Vitest : statuts d'un document avec « Lecture en cours » ;
  - Vitest : le test « 02 et 03 » devient « un prêt naît seulement d'une demande accordée ». Le texte 03 contient « Un prêt de
    la SCE naît seulement d'une demande de prêt accordée par les Engagements. » et `Prets.vue` ne contient plus « sans
    demande » ;
  - JUnit : « Qui peut interroger l'assistant : » liste les cinq rôles (droit `INTERROGER_ASSISTANT`), et la phrase « Qui peut
    accorder un prêt sans demande » disparaît ;
  - JUnit : texte 01, « Qui peut régler les pièces exigées d'un produit de prêt : les Engagements. » (`GERER_PRODUITS`).

  Lancer : FAIL avec le nom du texte et la phrase.
- [ ] **Step 2: Réécrire les textes** :
  - 01 : les pièces exigées, réglées dans la page « La SCE » ;
  - 02 : plus de prêt sans demande ; les pièces font partie de l'éligibilité ;
  - 03 : premier paragraphe ;
  - 06 : la lecture en arrière-plan, « Lecture en cours », la date d'expiration, le contrôle du revenu ;
  - 09 : les Engagements règlent les produits ; l'assistant est ouvert aux cinq rôles.

  Aucun nombre hors des phrases repères ; jamais « banque ».
- [ ] **Step 3: Lancer** : `tester-srv4.sh t8 TextesAssistantTest` et `npx vitest run src/textesAssistant.spec.js src/vocabulaire.spec.js` → vert.
- [ ] **Step 4: Guide** :
  - partie 14 (prêt seulement sur demande, pièces exigées) ;
  - partie 15 (Textract, lecture en arrière-plan, expiration, revenu) ;
  - partie 18 (accès élargi, questions sans réponse) ;
  - installation : Textract, bucket S3 et droits IAM, `app.ocr.provider=essai`, `app.documents.lecteurs`, migration V8.

  Retirer toute mention de Tesseract et de tessdata.

### Task 9: Parcours Edge, vérification complète, relecture

- [ ] **Step 1: Préparer** :
  - cluster jetable `pg-textes` (55433) et base neuve `verif_pieces` restaurée de `base-mockaroo-essai.dump` ;
  - jar par `tester-srv4.sh t9jar --jar`, lancé avec `--app.ocr.provider=essai --app.rag.provider=essai` (deux lecteurs,
    file réelle) ;
  - Vite sur 5180.
- [ ] **Step 2: Parcours** (`captures/pieces.mjs`, modèle sans identifiants complété par programme) :
  - Engagements : ils règlent « Pièce d'identité » et « Bulletin de salaire » sur un produit dans « La SCE » ;
  - Secrétariat : il dépose les deux pièces d'un client par lot (PNG d'essai), les voit passer de « Lecture en cours » à
    « En attente », valide la pièce d'identité avec sa date d'expiration et constate « Revenu mensuel : Concorde » sur le
    bulletin ;
  - client : il voit dans « Mes documents » les pièces de sa demande et un document rejeté avec son motif ;
  - Engagements : la fiche de la demande liste les pièces, et l'octroi passe une fois tout validé ;
  - « Prêts et échéances » n'a plus le bouton du prêt direct ;
  - Finances : ils voient « Assistant » et posent une question sans texte chargé ;
  - administrateur : il lit cette question dans « Questions restées sans réponse ».

  Puis je regarde les captures. Expected : aucun écart.
- [ ] **Step 3: Tout arrêter** par pid (jar, Vite et son esbuild, cluster) ; ports 8090, 5180, 55433 libres en IPv4 et IPv6.
- [ ] **Step 4: Vérification complète** :
  - `tester-srv4.sh t9fin` (suite entière) ;
  - `npx vitest run --maxWorkers=2 --minWorkers=1`, `npx eslint src`, `npx prettier --check` sur les fichiers touchés ;
  - marques VS Code.

  Expected : tout vert, sans marque nouvelle.
- [ ] **Step 5: Relecture finale** par moi (registre « Final review: self-review »), mémoire, compte rendu avec l'inventaire des
  suppressions et ce que l'utilisateur règle côté AWS.
