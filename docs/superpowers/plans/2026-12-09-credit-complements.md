# Crédit : saisie et annulation par le Secrétariat, garanties : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** permettre au Secrétariat de saisir une demande de prêt au nom d'un client et de l'annuler avec un motif, et
aux Engagements d'ajouter et de modifier les garanties d'un prêt en cours, avec les droits et les contrôles du serveur
qui vont avec.

**Architecture:** côté serveur, un droit nouveau (`SAISIR_DEMANDES`) ouvre au Secrétariat les deux routes déjà écrites
pour le personnel ; `DemandePretService.annuler` exige le motif quand la banque annule ; `GarantieService` contrôle
chaque écriture dans les crochets du CRUD générique. Côté site, deux fenêtres dans les pages existantes (nouvelle
demande, annulation) et une fenêtre de garantie dans la fiche du prêt.

**Tech Stack:** Spring Boot 4.1.2, Java 21, tests d'intégration `BaseIntegration` (H2) lancés par `tester-srv4.sh` ;
Vue 3.5, PrimeVue 4.5, Tailwind 4, Vitest 2.1 + @vue/test-utils (`fauxServeur`) ; parcours dans Edge par
playwright-core.

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-08-credit-complements-design.md`

## Global Constraints

- Secrétariat : reçoit `SAISIR_DEMANDES`, `CONSULTER_DEMANDES`, `CONSULTER_PRODUITS`, rien d'autre ; ni `DECIDER_DEMANDES` ni `GERER_PRETS`. Engagements et administrateur : sans `SAISIR_DEMANDES`.
- `POST /api/demandes-pret` et `POST /api/demandes-pret/*/annuler` : `ROLE_CLIENT` ou `SAISIR_DEMANDES`. Aucune route nouvelle, aucune migration Flyway.
- Annulation : motif obligatoire quand le personnel annule ; 255 caractères au plus pour tous ; le client garde son motif facultatif et « Annulée par le client ».
- Demande : produit obligatoire, montant plus grand que zéro, durée entière de 1 à 360 mois, objet de 255 caractères au plus (facultatif, absent du corps s'il est vide), date laissée au serveur.
- Garantie : prêt obligatoire, existant, non remboursé ; type obligatoire, 255 caractères au plus ; description facultative, 255 au plus ; valeur plus grande que zéro ; date d'évaluation obligatoire, au plus tard aujourd'hui ; le prêt d'une garantie ne change pas ; aucun bouton supprimer.
- Dates envoyées en jour local `AAAA-MM-JJ`.
- Textes au « vous », en français ; erreurs du serveur sous leur champ (`useFormulaire`) ; mobile : toute grille commence par `grid-cols-1`.
- Essais sur une copie jetable ; aucune donnée créée dans sce_db ; la page d'accueil du Secrétariat reste la Console de fraude.
- Pas de commit : l'utilisateur commite lui-même. `src/assets` n'est jamais modifié. Secrets : jamais affichés.

## Review Focus

- Date d'évaluation choisie le 09/12/2026 : le corps porte `'2026-12-09'`, jamais le jour d'avant (`toISOString` recule d'un jour à minuit, heure de Douala). Test : Tâche 5.
- Demande décidée par les Engagements pendant que le Secrétariat l'annule : le refus 400 s'affiche dans la fenêtre, la fiche se relit avec son nouveau statut. Test : Tâche 4.
- Garantie modifiée sans `pret` dans le corps : le serveur garde son prêt, au lieu d'une erreur de base. Test : Tâche 2.
- Montant à 0 ou durée 0, 361 ou 12,5 : bloqués avant l'envoi ; un refus du serveur s'affiche sous son champ. Test : Tâche 3.
- L'import Mockaroo crée ses 26 garanties par `GarantieService` : avec les nouveaux contrôles, la suite complète avec les fichiers Mockaroo reste verte. Test : Tâche 2.

## Fichiers

Serveur (`c:\Users\Admin\Desktop\demo\src`) :
- Modifier `main/java/com/example/demo/security/UtilisateurAutorise.java`, `main/java/com/example/demo/security/SecurityConfig.java`,
  `main/java/com/example/demo/service/DemandePretService.java`, `main/java/com/example/demo/service/GarantieService.java`.
- Tests : créer `test/java/com/example/demo/integration/SaisieDemandesIntegrationTest.java`,
  `test/java/com/example/demo/integration/GarantiesIntegrationTest.java` ; modifier
  `test/java/com/example/demo/integration/MatriceDroitsIntegrationTest.java`, `test/java/com/example/demo/integration/CreditPagesIntegrationTest.java`.

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Créer `components/credit/NouvelleDemande.vue`, `components/credit/AnnulationDemande.vue`,
  `components/credit/FormulaireGarantie.vue`.
- Modifier `views/DemandesPret.vue`, `components/credit/FicheDemande.vue`, `components/credit/FichePret.vue`,
  `service/libelles.js`.
- Tests : modifier `views/DemandesPret.spec.js`, `views/Prets.spec.js`, `service/libelles.spec.js`, `navigation.spec.js`.

Essais et documentation : `<scratchpad>/outils/demarrer-essai-credit2.ps1`, `<scratchpad>/captures/credit2.mjs` ;
`c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` ; mémoire `frontend-decisions.md`.

## Commandes

- Serveur : `bash <scratchpad>/outils/tester-srv4.sh <nom> <Classe,...>` ; toute la suite, données Mockaroo comprises :
  `bash <scratchpad>/outils/tester-srv4.sh <nom>` ; jar : `bash <scratchpad>/outils/tester-srv4.sh <nom> --jar`.
- Site : comme le plan des modèles de fraude (`npx vitest run …`, eslint, prettier, `npx vite build`).
- Copie jetable : `pg-quatre-pages` (port 55433), base `verif_credit2` restaurée depuis
  `<scratchpad>/sce_db-avant-journal-et-ml.dump`.

---

### Task 1: Serveur : le Secrétariat saisit et annule une demande

**Files:** Modify `UtilisateurAutorise.java`, `SecurityConfig.java`, `DemandePretService.java` ; Test
`SaisieDemandesIntegrationTest.java` (hérite de `BaseIntegration`), `MatriceDroitsIntegrationTest.java`.

**Interfaces:**
- Produces: `UtilisateurAutorise.SAISIR_DEMANDES = "SAISIR_DEMANDES"`, dans le jeu du Secrétariat avec
  `CONSULTER_DEMANDES` et `CONSULTER_PRODUITS` ; `SecurityConfig` : les deux routes en
  `hasAnyAuthority(ROLE_CLIENT, SAISIR_DEMANDES)`. `DemandePretService.annuler(Long, String, Authentication)` : motif
  vide et personnel → `ValidationException.surChamp("motif", "Le motif de l'annulation est obligatoire quand la banque
  annule une demande.")` ; motif de plus de 255 caractères (après `trim`) → `surChamp("motif", "Le motif fait 255
  caractères au plus.")`, pour tous ; contrôles faits avant tout changement de la demande.

- [ ] **Step 1: Write the failing tests** (`SaisieDemandesIntegrationTest`) :
  - `leSecretariatSaisitUneDemandePourUnClient` : `POST /api/demandes-pret` en Secrétariat, `client.idClient` d'un
    client créé → 201, `statut` `EN_ATTENTE`, `idClient` égal, `dateDemande` du jour.
  - `leSecretariatAnnuleAvecUnMotif` → 200, `ANNULEE`, `motifDecision` « À la demande du client, par téléphone ».
  - `sansMotifLaBanqueNAnnulePas` : corps absent, puis `{"motif":"  "}` → 400 avec `champs.motif` ; la demande reste
    `EN_ATTENTE`.
  - `unMotifDePlusDe255CaracteresEstRefuse` : 256 caractères → 400 `champs.motif`, en Secrétariat et en client.
  - `leClientAnnuleToujoursSansMotif` → 200, « Annulée par le client ».
  - `leSecretariatNeDecidePas` (octroyer, refuser → 403) ; `lesEngagementsNeSaisissentPas` (`POST` → 403).
  - `leSecretariatLitLesDemandesEtLesProduits` (`GET /api/demandes-pret`, `/{id}`, `/{id}/eligibilite`,
    `/api/produits-pret` → 200).
  - Matrice : `SEC` ajouté aux lectures des demandes, à l'éligibilité, aux lectures des produits ; `POST
    /api/demandes-pret` et `/{id}/annuler` → `Set.of(CLIENT, SEC)`.
- [ ] **Step 2: Run** `bash <scratchpad>/outils/tester-srv4.sh saisie SaisieDemandesIntegrationTest,MatriceDroitsIntegrationTest` → FAIL (403 au lieu de 201, matrice).
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 2: Serveur : contrôles des garanties

**Files:** Modify `GarantieService.java` ; Test `GarantiesIntegrationTest.java`, `CreditPagesIntegrationTest.java`
(`garantiesDUnPretLisibles` envoie une `dateEvaluation`).

**Interfaces:**
- Produces: `GarantieService(GarantieRepository depot, PretRepository prets)` ; `avantCreation(Garantie)` et
  `avantModification(Garantie existant, Garantie nouvelles)` lèvent `ValidationException.surChamps(Map<String,String>)`
  avec toutes les erreurs à la fois, et remplacent `pret` par le prêt lu en base :
  - `pret` : absent → « Le prêt de la garantie est obligatoire. » ; inconnu → « Le prêt n° 12 n'existe pas. » ;
    statut `REMBOURSE` → « Le prêt n° 12 est remboursé : ses garanties ne changent plus. » (un statut `null` compte en
    cours) ; en modification, absent → repris de la garantie existante ; autre prêt → « Une garantie reste attachée à
    son prêt. » ;
  - `typeGarantie` (espaces du bord retirés) : vide → « Le type de garantie est obligatoire. » ; plus de 255 → « Le
    type fait 255 caractères au plus. » ; `description` : vide → `null`, plus de 255 → « La description fait 255
    caractères au plus. » ;
  - `valeurEstimee` : absente ou ≤ 0 → « La valeur estimée doit être plus grande que zéro. » ;
  - `dateEvaluation` : absente → « La date d'évaluation est obligatoire. » ; après aujourd'hui → « La date
    d'évaluation ne peut pas être dans le futur. »

- [ ] **Step 1: Write the failing tests** (`GarantiesIntegrationTest`, prêts créés par `POST /api/prets` en Engagements) :
  - `ajouteUneGarantieAUnPretEnCours` → 201, puis `GET /api/garanties/pret/{id}` la liste avec sa date.
  - `refuseToutesLesErreursALaFois` : corps `{"pret":{"idPret":…},"valeurEstimee":0,"dateEvaluation":"<demain>"}` →
    400, `champs` `typeGarantie`, `valeurEstimee`, `dateEvaluation` ; type de 256 caractères → `champs.typeGarantie`.
  - `refuseUnPretInconnuOuAbsent` (`champs.pret`).
  - `refuseUnPretRembourse` : prêt d'un mois, son échéance payée par les Finances (`POST /api/echeances/{id}/payer`),
    prêt `REMBOURSE` → 400 `champs.pret`.
  - `modifieSansChangerDePret` : `PUT` sans `pret` → 200, garantie toujours sur son prêt ; `PUT` vers un autre prêt →
    400 `champs.pret`.
- [ ] **Step 2: Run** `bash <scratchpad>/outils/tester-srv4.sh garanties GarantiesIntegrationTest,CreditPagesIntegrationTest` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Run** toute la suite : `bash <scratchpad>/outils/tester-srv4.sh credit2` → BUILD SUCCESS, 0 échec (import
  Mockaroo compris).

### Task 3: Site : le Secrétariat saisit une demande

**Files:** Create `components/credit/NouvelleDemande.vue` ; Modify `views/DemandesPret.vue`, `navigation.spec.js` ; Test
`views/DemandesPret.spec.js`.

**Interfaces:**
- Consumes: `GET /produits-pret` (`idProduit`, `nomProduit`, `tauxInteret`, `montantMin`, `montantMax`, `dureeMinMois`,
  `dureeMaxMois`) ; `POST /demandes-pret` `{ client: { idClient }, produitPret: { idProduit }, montantSouhaite,
  dureeSouhaiteeMois, motif? }` (201, `DemandePretDTO`) ; `ChoixClient.vue` ; `fourchette`, `duree`, `taux` de
  `service/format.js`.
- Produces: `NouvelleDemande.vue` : `v-model:visible`, prop `client` (`{ idClient, nomComplet }` ou `null`) ; émet
  `deposee` (la demande) ; la page ouvre alors `?demande=<idDemande>` et relit la liste. Erreurs locales : `client`
  « Choisissez le client. » ; `produitPret` « Choisissez le produit de prêt. » ; `montantSouhaite` « Le montant doit
  être plus grand que zéro. » ; `dureeSouhaiteeMois` « Entre 1 et 360 mois, en nombre entier. » Hors des limites du
  produit, la remarque « En dehors des limites de ce produit : les Engagements en tiendront compte. » (sans blocage).
  Bouton « Nouvelle demande » pour `SAISIR_DEMANDES` ; l'introduction de la page, pour qui a `SAISIR_DEMANDES` sans
  `DECIDER_DEMANDES` : « Les demandes des clients : saisie et annulation. La décision revient aux Engagements. »

- [ ] **Step 1: Write the failing tests:**
  - `Secrétariat : nouvelle demande pour le client de l'adresse` (`?client=5` prérempli ; corps exact avec `motif`
    « Achat d'un taxi » ; adresse `?demande=61` ; liste relue).
  - `objet vide : absent du corps`.
  - `champs obligatoires et bornes, sans rien envoyer` (montant 0 ; durées 0, 361, 12,5).
  - `limites du produit en aide, remarque hors limites sans blocage`.
  - `erreurs du serveur sous leur champ` (400 `champs.client` « Email invalide (le client doit avoir une adresse e-mail
    valide) » sous le client).
  - `Engagements, Finances et administrateur : pas de Nouvelle demande`.
  - navigation, vrais droits : le Secrétariat a `['sce', 'clients', 'comptes', 'fraude', 'documents', 'demandes']`,
    arrive sur `fraude`, et son menu a « Crédit » avec `demandes` seulement.
- [ ] **Step 2: Run** `npx vitest run src/views/DemandesPret.spec.js src/navigation.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement** (fenêtre comme `DepotDocuments` ; produit en `Select` ; montant et durée en `InputNumber`).
  **Step 4: Run** → PASS.

### Task 4: Site : annuler une demande

**Files:** Create `components/credit/AnnulationDemande.vue` ; Modify `components/credit/FicheDemande.vue` ; Test
`views/DemandesPret.spec.js`.

**Interfaces:**
- Consumes: `POST /demandes-pret/{id}/annuler` `{ motif }`.
- Produces: `AnnulationDemande.vue` : `v-model:visible`, prop `demande` ; émet `annulee`. Dans `FicheDemande.vue`, le
  bouton « Annuler la demande » (`SAISIR_DEMANDES`, demande `EN_ATTENTE`) ; après `annulee`, la fiche se relit et émet
  `modifie` (liste relue). Erreur locale : `motif` « Le motif est obligatoire : il explique l'annulation. » ;
  `maxlength` 255 ; rappel « L'annulation est définitive. »

- [ ] **Step 1: Write the failing tests:**
  - `Secrétariat : annule une demande en attente avec un motif` (corps `{ motif }` ; fiche relue : « Annulée » et le
    motif ; liste relue).
  - `motif obligatoire, sans rien envoyer`.
  - `demande décidée entre-temps : le refus dans la fenêtre, la fiche relue` (400 « La demande n°61 est … »).
  - `pas d'Annuler sur une demande décidée, ni pour les Engagements`.
  - `Secrétariat : l'éligibilité se lit, ni Accorder ni Refuser`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 5: Site : ajouter et modifier les garanties

**Files:** Create `components/credit/FormulaireGarantie.vue` ; Modify `components/credit/FichePret.vue`,
`service/libelles.js` ; Test `views/Prets.spec.js`, `service/libelles.spec.js`.

**Interfaces:**
- Consumes: `POST /garanties` et `PUT /garanties/{id}`, corps `{ typeGarantie, description, valeurEstimee,
  dateEvaluation: 'AAAA-MM-JJ', pret: { idPret } }` ; puis `GET /garanties/pret/{id}`.
- Produces: `libelles.js` : `TYPES_GARANTIE = ['Hypothèque', 'Caution personnelle', 'Nantissement de compte', 'Gage de
  véhicule', 'Assurance décès-invalidité']`. `FormulaireGarantie.vue` : `v-model:visible`, props `idPret`, `garantie`
  (`null` pour un ajout), `types` (suggestions : `TYPES_GARANTIE` et les types du prêt, sans doublon) ; émet
  `enregistree`. Erreurs locales : `typeGarantie` « Le type de garantie est obligatoire. » ; `valeurEstimee` « La
  valeur estimée doit être plus grande que zéro. » ; `dateEvaluation` « La date d'évaluation est obligatoire. » ;
  `DatePicker` avec `:max-date` aujourd'hui et `:manual-input="false"` ; jour local comme `FormulaireRelance` (`iso`).
  Dans `FichePret.vue` : « Ajouter une garantie » et « Modifier » sur chaque ligne pour `GERER_PRETS` et un prêt en
  cours ; prêt remboursé : « Prêt remboursé : ses garanties ne changent plus. »

- [ ] **Step 1: Write the failing tests:**
  - `Engagements : ajoute une garantie à un prêt en cours` (corps exact ; date choisie le 09/12/2026 →
    `'2026-12-09'`, horloge simulée à 00 h 30 ; liste relue).
  - `modifie une garantie : champs préremplis, PUT sur son numéro`.
  - `champs obligatoires, sans rien envoyer`.
  - `erreurs du serveur sous leur champ` (400 `champs.dateEvaluation`).
  - `prêt remboursé : ni Ajouter ni Modifier, et la phrase`.
  - `Finances et administrateur : garanties en lecture seule`.
  - libellés : `TYPES_GARANTIE`.
- [ ] **Step 2: Run** `npx vitest run src/views/Prets.spec.js src/service/libelles.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 6: Vérification complète, parcours dans Edge, guide

**Files:** Create `<scratchpad>/outils/demarrer-essai-credit2.ps1` (copie de `demarrer-essai-documents.ps1`, base
`verif_credit2`, faite sans l'afficher), `<scratchpad>/captures/credit2.mjs` ; Modify
`c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` (droits du Secrétariat ; partie 14 : saisie, annulation, garanties) ;
mémoire `frontend-decisions.md`.

- [ ] **Step 1:** toute la suite du serveur (`tester-srv4.sh credit2`), toute la suite Vitest, eslint, prettier,
  `npx vite build`. Expected : tout vert, aucun avertissement nouveau.
- [ ] **Step 2:** copie `verif_credit2`, jar construit après les Tâches 1 et 2, Vite sur 5173 ; un client de la copie
  reçoit une adresse e-mail vide (SQL, copie seulement). Parcours `credit2.mjs`, bureau 1366 px et téléphone 390 px,
  captures regardées une à une :
  - Secrétariat : fiche d'un client › « Ses demandes de prêt » › « Nouvelle demande » ; la fiche de la demande s'ouvre ;
    le client sans adresse e-mail est refusé sous le champ client ;
  - Engagements : lisent la demande, son éligibilité, accordent le prêt ; dans la fiche du prêt, ajoutent une garantie
    puis en corrigent la valeur ;
  - Secrétariat : saisit une seconde demande et l'annule avec un motif ; la fiche montre « Annulée » et le motif ;
  - administrateur : lit les demandes et les garanties sans bouton d'action.
  Expected : aucun écart, aucune erreur dans la console du navigateur.
- [ ] **Step 3:** guide et mémoire (dire que les droits nouveaux s'appliquent au prochain démarrage de l'application,
  sans migration) ; arrêter Vite, le jar et l'instance PostgreSQL ; supprimer `verif_credit2`.
