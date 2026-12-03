# Crédit, échéances, recouvrement, puis relances : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ajouter au site du personnel les pages Demandes de prêt, Prêts et échéances et Recouvrement (phase A), puis le
suivi des relances par les Engagements (phase B).

**Architecture:** phase A : côté serveur, une éligibilité chiffrée et des messages lisibles (une petite classe de
formats, `Textes`) ; côté site, une page Vue par sujet, le détail ouvert par l'adresse (`?demande=`, `?pret=`), des
calculs de recouvrement purs et testés (`service/recouvrement.js`) et un composant d'encaissement partagé par la fiche
d'un prêt et la page Recouvrement. Phase B : une table `relances` (Flyway V6), un service qui porte toutes les règles et
l'état des promesses, trois routes et un droit `RELANCER_IMPAYES` donné aux seuls Engagements ; le site les affiche.

**Tech Stack:** Spring Boot 4.1.2, JPA, Flyway, tests d'intégration HTTP sur H2 (`BaseIntegration`) ; Vue 3.5,
PrimeVue 4.5, Tailwind 4, Vitest 2.1 + @vue/test-utils (`fauxServeur`).

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-03-credit-echeances-recouvrement-design.md`

## Global Constraints

- Phase A : aucun droit nouveau ; `UtilisateurAutorise.TABLE_PERMISSIONS` et `SecurityConfig` ne changent pas.
- Phase B : un seul droit nouveau, `RELANCER_IMPAYES`, pour `ROLE_ENGAGEMENTS` seulement.
- Séparation des tâches : les Finances n'accordent ni ne refusent ; les Engagements n'encaissent pas ; l'administrateur lit seulement.
- Aucun bouton de suppression ; une relance ne se modifie ni ne se supprime.
- Aucune règle du serveur recalculée dans le navigateur : mensualité, endettement, éligibilité, ordre des échéances, état d'une promesse.
- Textes au « vous », en français ; montants par `service/format.js` ; un état = icône + libellé (`Statut.vue`, `libelles.js`).
- Messages du serveur : montants « 100 000 FCFA » et pourcentages « 41,20 % » avec des espaces insécables (U+00A0), dates « jj/mm/aaaa ».
- Tranches de retard identiques à `Calculs.TRANCHES` : « 1 à 30 jours », « 31 à 60 jours », « 61 à 90 jours », « 91 à 180 jours », « Plus de 180 jours ».
- Mobile : toute grille commence par `grid-cols-1` ; une seule `zone-impression` à l'écran au moment d'imprimer.
- Contrôleurs via services ; aucune donnée créée par Claude dans sce_db ; essais sur une copie jetable ; la migration V6 n'est jamais appliquée par Claude à sce_db.
- Pas de commit : l'utilisateur commite lui-même. `src/assets` (sous-module) n'est jamais modifié.

## Review Focus

- Client sans compte actif au moment d'accorder : aucun compte proposé, le message dit de demander une ouverture aux Finances, la confirmation reste désactivée. Test : Tâche 4.
- Échéance encore « A_VENIR » dont la date est passée (marquage de la nuit pas encore fait) : affichée « En retard » et comptée au recouvrement. Tests : Tâches 3 et 5.
- Demande décidée entre-temps par un collègue : le refus 400 du serveur s'affiche, la fiche et la liste se relisent. Test : Tâche 4.
- Encaissement refusé (fonds insuffisants, compte bloqué) : message dans le cadre, aucun reçu, échéancier inchangé. Test : Tâche 5.
- Promesse dont la date est passée sans paiement, ou payée après la date : « non tenue ». Tests : Tâches 7 et 8.

## Fichiers

Serveur (`c:\Users\Admin\Desktop\demo\src`) :
- Créer `main/java/com/example/demo/service/Textes.java` ; modifier `service/PretService.java`, `service/DemandePretService.java`, `service/EcheanceService.java`, `service/UtilisateurDashboardService.java`, `dto/ResultatEligibilite.java`.
- Phase B : créer `main/resources/db/migration/commun/V6__relances.sql`, `model/Relance.java`, `repository/RelanceRepository.java`, `dto/RelanceDTO.java`, `service/RelanceService.java`, `controller/RelanceController.java` ; modifier `security/UtilisateurAutorise.java`, `security/SecurityConfig.java`.
- Tests : créer `test/java/com/example/demo/service/TextesTest.java`, `integration/CreditPagesIntegrationTest.java`, `integration/RelancesIntegrationTest.java`, `service/RelanceServiceTest.java` ; modifier `integration/MatriceDroitsIntegrationTest.java` et les tests qui citent les anciens textes.

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Modifier `navigation.js`, `router/index.js`, `service/libelles.js`, `components/clients/FicheClient.vue`, `components/administration/ComptesPersonnel.vue` (phase B).
- Créer `service/recouvrement.js`, `components/credit/ComptesDuClient.vue`, `components/credit/FicheDemande.vue`, `components/credit/FichePret.vue`, `components/credit/Echeancier.vue`, `components/credit/EncaissementEcheance.vue`, `components/credit/PretSansDemande.vue`, `views/DemandesPret.vue`, `views/Prets.vue`, `views/Recouvrement.vue` ; phase B : `components/credit/FormulaireRelance.vue`, `components/credit/HistoriqueRelances.vue`.
- Tests : créer `service/recouvrement.spec.js`, `views/DemandesPret.spec.js`, `views/Prets.spec.js`, `views/Recouvrement.spec.js` ; modifier `navigation.spec.js`, `router/index.spec.js`, `views/Clients.spec.js`, `components/administration/ComptesPersonnel.spec.js`.

Documentation : `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` ; mémoire `frontend-decisions.md`.

## Commandes

- Serveur : `bash <scratchpad>/outils/tester-srv4.sh <nom> <Classe,...>` (recopie `src` et `pom.xml` dans la copie
  `srv4`, tests Maven hors ligne) ; sans classe : toute la suite ; `--jar` : le jar des essais.
- Site (dans `frontend-bancaire`) : `npx vitest run <fichier>`, `npx eslint src --ext .vue,.js`,
  `npx prettier --check "src/**/*.{js,vue}"`, `npx vite build`.

---

## Phase A

### Task 1: Messages lisibles du crédit

**Files:**
- Create: `main/java/com/example/demo/service/Textes.java`
- Modify: `service/PretService.java`, `service/DemandePretService.java`, `service/EcheanceService.java`, `service/UtilisateurDashboardService.java`
- Test: `test/java/com/example/demo/service/TextesTest.java`, `test/java/com/example/demo/integration/CreditPagesIntegrationTest.java` (étend `BaseIntegration`)

**Interfaces:**
- Produces: `final class Textes` (constructeur privé) : `static String montant(BigDecimal)` (arrondi à l'unité, groupes
  de trois chiffres et « FCFA » séparés par U+00A0 ; `null` → « — ») ; `static String pourcent(BigDecimal)` (deux
  décimales, virgule, U+00A0 avant « % ») ; `static String date(LocalDate)` (« jj/mm/aaaa ») ;
  `static String statutDemande(String)` (EN_ATTENTE « en attente », VALIDE « accordée », REFUSEE « refusée », ANNULEE
  « annulée », autre code rendu tel quel).

- [ ] **Step 1: Write the failing tests**
  - `TextesTest` : `montant(new BigDecimal("1500000.4"))` = `"1\u00A0500\u00A0000\u00A0FCFA"` ; `montant(null)` = `"—"` ;
    `pourcent(new BigDecimal("41.2"))` = `"41,20\u00A0%"` ; `date(LocalDate.of(2026, 1, 15))` = `"15/01/2026"` ;
    `statutDemande("REFUSEE")` = `"refusée"`.
  - `CreditPagesIntegrationTest.messagesLisiblesDuCredit` (texte lu dans le champ `erreur` de la réponse) :
    - demande déposée par un client, refusée, puis octroyée → 400, `"La demande n°<id> est refusée : seule une demande en attente peut être accordée."` ;
    - prêt accordé depuis une demande, paiement de l'échéance n°2 avant la n°1 → 400, `"Les échéances se paient dans l'ordre : payez d'abord l'échéance n°1 (du <jj/mm/aaaa de la n°1>)."` ;
    - `POST /api/prets` de 50 000 (minimum du produit : 100 000) → 400, l'erreur contient `"inférieur au minimum du produit (100\u00A0000\u00A0FCFA)"` ;
    - `POST /api/prets` sans compte → 400, `champs.compteDeblocage` = `"Le compte de déblocage est obligatoire : c'est lui qui reçoit les fonds du prêt."`.
- [ ] **Step 2: Run** `tester-srv4.sh t1-rouge TextesTest,CreditPagesIntegrationTest` → FAIL (classe absente, anciens textes).
- [ ] **Step 3: Implement** les textes, mot pour mot :
  - `exigerEnAttente` et `octroyerDepuisDemande` : « La demande n°{id} est {statutDemande} : seule une demande en attente peut être {accordée | refusée | annulée}. »
  - `EcheanceService.payer` : « Les échéances se paient dans l'ordre : payez d'abord l'échéance n°{n} (du {date}). » ; sans compte (champ `idCompte`) : « Indiquez le compte à prélever : ce prêt n'a pas de compte de déblocage. »
  - `creerPret` (champ `compteDeblocage`) : texte du test ; `octroyerDepuisDemande` sans compte (champ `idCompteDeblocage`) : « Choisissez le compte qui recevra les fonds du prêt. » ; « … elle ne peut pas être accordée. »
  - bornes : « Le montant demandé ({m}) est inférieur au minimum du produit ({min}). », « Le montant demandé ({m}) dépasse le maximum du produit ({max}). », « La durée demandée ({n} mois) est inférieure à la durée minimale du produit ({min} mois). », « La durée demandée ({n} mois) dépasse la durée maximale du produit ({max} mois). »
  - endettement : « Prêt refusé : le taux d'endettement calculé ({pourcent}) dépasse la limite autorisée de 33 %. » suivi, s'il y a des prêts en cours, de « Il compte les mensualités des prêts en cours du client ({montant} par mois). »
  - `employeRattache` : « Votre compte n'est rattaché à aucun employé : un administrateur doit le renseigner (Supervision › Comptes du personnel) avant que vous puissiez accorder un prêt. »
  - Mettre à jour les tests qui citent les anciens textes (chercher « paie d'abord », « EN_ATTENTE peut », « minimum autorisé », « limite autorisée de 33% », « compteDeblocage.idCompte », « octroyer un prêt »).
- [ ] **Step 4: Run** les deux classes et les tests modifiés → PASS.

### Task 2: Éligibilité chiffrée, garanties lisibles, suite du serveur

**Files:**
- Modify: `dto/ResultatEligibilite.java`, `service/PretService.java` (`evaluerEligibilite`) ; si le test des garanties échoue : créer `dto/GarantieDTO.java`, modifier `controller/GarantieController.java`, `service/GarantieService.java`
- Test: `CreditPagesIntegrationTest.java`

**Interfaces:**
- Produces: `public record ResultatEligibilite(boolean eligible, String motif, BigDecimal mensualite, BigDecimal tauxEndettement, BigDecimal limiteEndettement, BigDecimal mensualitesEnCours)` ; JSON de `GET /api/demandes-pret/{id}/eligibilite` avec ces six champs (`null` pour une valeur incalculable ; jamais le revenu).
- Produces: `GET /api/garanties/pret/{pretId}` → `[{ idGarantie, typeGarantie, description, valeurEstimee, dateEvaluation }]`.

- [ ] **Step 1: Write the failing tests** dans `CreditPagesIntegrationTest` :
  - `eligibiliteChiffree` : client du socle (revenu 500 000, charges 50 000), demande de 200 000 sur 6 mois → `eligible`,
    `limiteEndettement` = 33, `mensualitesEnCours` = 0, `mensualite` entre 34 000 et 35 000, `tauxEndettement` =
    (50 000 + mensualite) × 100 / 500 000 arrondi à deux décimales. Après l'octroi de ce prêt, une demande de 1 000 000
    sur 12 mois → non éligible, `mensualitesEnCours` = mensualité du premier prêt, `tauxEndettement` > 33, et le `motif`
    contient `Textes.pourcent(tauxEndettement)` et `Textes.montant(mensualitesEnCours)`.
  - `garantiesDUnPretLisibles` : les Engagements créent une garantie (`POST /api/garanties`, `pret: { idPret }`, type
    « Hypothèque », valeur 5 000 000) ; les Finances lisent `GET /api/garanties/pret/{id}` → 200, un élément avec
    `typeGarantie` et `valeurEstimee`, et le corps ne contient ni « client » ni « idCompte ».
- [ ] **Step 2: Run** `-Dtest=CreditPagesIntegrationTest` → FAIL (champs absents ; garanties : à constater).
- [ ] **Step 3: Implement** : `evaluerEligibilite` calcule mensualité (`calculerMensualite` au taux du produit),
  mensualités en cours (`mensualitesDesPretsEnCours`), taux (`calculerTauxEndettement`, deux décimales, HALF_UP) quand le
  revenu est positif ; le refus garde le motif de `verifierEligibilite`. Garanties : seulement si leur test échoue,
  `GarantieDTO` (les cinq champs) pour cette route.
- [ ] **Step 4: Run** `CreditPagesIntegrationTest`, puis la suite complète → tout vert ; puis `--jar`.

### Task 3: Plan du site, libellés et calculs du recouvrement

**Files:**
- Modify: `navigation.js`, `router/index.js`, `service/libelles.js`, `components/clients/FicheClient.vue`
- Create: `service/recouvrement.js` (et des gabarits vides `views/DemandesPret.vue`, `views/Prets.vue`, `views/Recouvrement.vue`)
- Test: `navigation.spec.js`, `router/index.spec.js`, `service/recouvrement.spec.js`, `views/Clients.spec.js`

**Interfaces:**
- Produces:
  - `SECTIONS` : ajouter `{ code: 'credit', titre: 'Crédit' }` après `quotidien`. `PAGES` : `demandes` (`/demandes-pret`,
    « Demandes de prêt », `pi pi-inbox`, `['CONSULTER_DEMANDES']`), `prets` (`/prets`, « Prêts et échéances »,
    `pi pi-briefcase`, `['CONSULTER_PRETS']`), `recouvrement` (`/recouvrement`, « Recouvrement », `pi pi-calendar-times`,
    `['CONSULTER_PRETS']`), section `credit`. `ORDRE_ACCUEIL = ['supervision', 'fraude', 'guichet', 'demandes', 'sce']`.
  - `libelles.js` : `statutDemande` (EN_ATTENTE « En attente » attention, VALIDE « Accordée » bon, REFUSEE « Refusée »
    neutre, ANNULEE « Annulée » neutre) et `STATUTS_DEMANDE_PROPOSES` ; `statutPret` (ACTIF « En cours » info, REMBOURSE
    « Remboursé » bon ; vide = ACTIF) et `STATUTS_PRET_PROPOSES` ; `statutEcheance` (A_VENIR « À venir » neutre,
    EN_RETARD « En retard » critique, PAYEE « Payée » bon).
  - `recouvrement.js` : `TRANCHES` (les cinq libellés) ; `joursDeRetard(dateEcheance, aujourdhui = new Date())` (jours
    entiers, dates locales) ; `trancheRetard(jours)` (`null` si jours ≤ 0) ; `etatEcheance(echeance, aujourdhui)` →
    `'PAYEE' | 'EN_RETARD' | 'A_VENIR'` (non payée et datée d'avant aujourd'hui = en retard, quel que soit
    `statutPaiement`) ; `resteEcheance(echeance)` (montant dû moins `montantPaye`, au moins 0 ; 0 si payée) ;
    `regrouperParPret(echeances, aujourdhui)` → `[{ idPret, numeroPret, idClient, nomClient, echeances, nombre, montant,
    plusAncienne, jours, tranche }]` trié par jours décroissants ; `bilan(dossiers)` → `{ montant, prets, clients,
    parTranche: [{ tranche, prets, montant }] }` (les cinq tranches, même vides).
  - `FicheClient.vue` : liens « Ses demandes de prêt » (`/demandes-pret?client=`, avec `CONSULTER_DEMANDES`) et
    « Ses prêts » (`/prets?client=`, avec `CONSULTER_PRETS`).

- [ ] **Step 1: Write the failing tests**
  - navigation : Engagements → accueil `demandes`, section « Crédit » avec les trois pages ; Finances → `guichet`,
    section « Crédit » avec les trois pages ; Secrétariat et Communication : pas de section « Crédit » ; admin : `supervision`.
  - routeur : `/recouvrement` refusé au Secrétariat (retour à l'accueil), permis aux Finances.
  - recouvrement : jours 30 → « 1 à 30 jours », 31 → « 31 à 60 jours », 60, 61 → « 61 à 90 jours », 90, 91 →
    « 91 à 180 jours », 180, 181 → « Plus de 180 jours », 0 → `null` ; une échéance `A_VENIR` datée d'hier est
    `EN_RETARD` ; regroupement : deux échéances du même prêt (une avec un acompte de 10 000 sur 34 510) → `nombre` 2,
    `montant` = somme des restes, `plusAncienne` = la plus vieille date ; `bilan` : clients distincts, montants par tranche.
  - Clients : la fiche mène à « Ses demandes de prêt » et « Ses prêts » pour les Engagements, à aucun des deux pour le Secrétariat.
- [ ] **Step 2: Run** `npx vitest run src/navigation.spec.js src/router src/service/recouvrement.spec.js src/views/Clients.spec.js` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 4: Page Demandes de prêt

**Files:** Create `components/credit/ComptesDuClient.vue`, `components/credit/FicheDemande.vue`, `views/DemandesPret.vue` ; Test `views/DemandesPret.spec.js` (même socle que `Comptes.spec.js`).

**Interfaces:**
- Consumes: `useListeServeur('/demandes-pret', { tri, filtres: () => ({ statut, idClient }) })` ; `GET /demandes-pret?statut=X&taille=1` (chiffres par `X-Total-Count`) ; `GET /demandes-pret/{id}`, `GET /produits-pret/{id}`, `GET /demandes-pret/{id}/eligibilite` (demande en attente seulement) ; `POST /demandes-pret/{id}/octroyer` `{ idCompteDeblocage }` (201 `PretDTO`) ; `POST /demandes-pret/{id}/refuser` `{ motif }` ; `ChoixClient.vue`.
- Produces: `ComptesDuClient.vue` : v-model = `idCompte` (Number | null) ; props `idClient` (obligatoire), `inputId`,
  `invalid`, `parDefaut` (compte présélectionné s'il est dans la liste, sinon le premier) ; lit
  `GET /comptes?idClient=&statut=ACTIF&taille=50` ; options « numéro · type · solde » ; liste vide → « Ce client n'a
  aucun compte actif : demandez aux Finances de lui en ouvrir un. » et émet `vide`. Adresses `/demandes-pret?demande=<id>`, `?client=<id>`.

- [ ] **Step 1: Write the failing tests:**
  - `liste les demandes en attente, la plus ancienne d'abord, et compte par statut` (`statut: 'EN_ATTENTE'`, `tri: 'dateDemande,asc'` ; autre statut → `dateDemande,desc` ; tuiles En attente, Accordées, Refusées).
  - `fiche : éligibilité chiffrée` (« 34 510 FCFA », « 16,90 % », limite « 33 % »).
  - `accorde le prêt sur un compte du client : récapitulatif, confirmation, liens vers le prêt et le relevé`.
  - `non éligible : Accorder est désactivé et la raison est dite`.
  - `client sans compte actif : aucun compte proposé, la confirmation reste désactivée`.
  - `refuse avec un motif obligatoire` (motif vide → erreur locale, aucun envoi ; puis `{ motif }`).
  - `demande déjà décidée ailleurs : le refus du serveur s'affiche et la fiche se relit` (400 puis relecture).
  - `Finances et administrateur : lecture seule` ; `filtre par client depuis l'adresse` (`?client=5` → `idClient: 5`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (la fiche montre client, produit et ses bornes, montant, durée,
  motif du client ; une demande décidée montre la décision, son motif et, accordée, le lien vers son prêt). **Step 4: Run** → PASS.

### Task 5: Page Prêts et échéances

**Files:** Create `components/credit/FichePret.vue`, `components/credit/Echeancier.vue`, `components/credit/EncaissementEcheance.vue`, `components/credit/PretSansDemande.vue`, `views/Prets.vue` ; Test `views/Prets.spec.js`.

**Interfaces:**
- Consumes: `useListeServeur('/prets', { tri: 'dateOctroi,desc', filtres: () => ({ statut, idClient }) })` ; `GET /prets/{id}`, `GET /echeances/pret/{id}`, `GET /garanties/pret/{id}`, `GET /produits-pret` ; `POST /echeances/{id}/payer` `{ idCompte }` ; `GET /comptes/{id}` (solde après) ; `POST /prets` `{ client: { idClient }, produitPret: { idProduit }, montantAccorde, dureeMois, compteDeblocage: { idCompte } }` ; `ComptesDuClient.vue`, `recouvrement.js`.
- Produces: `EncaissementEcheance.vue` : props `pret` (`PretDTO`) et `echeance` (`EcheanceDTO`, la plus ancienne non
  payée) ; étapes saisie (compte : `ComptesDuClient` avec `parDefaut` = `pret.idCompteDeblocage` ; montant dû non
  modifiable), vérification (solde avant et après), reçu (« Imprimer le reçu ») ; émet `encaissee` (échéance payée).
  Adresses `/prets?pret=<id>`, `?client=<id>`.

- [ ] **Step 1: Write the failing tests:**
  - `liste les prêts et ouvre la fiche : chiffres, échéancier et garanties` (mensualité, payé, reste dû, prochaine échéance).
  - `une échéance à venir dont la date est passée s'affiche en retard`.
  - `Finances : encaisse l'échéance due : compte, vérification, reçu` (bouton sur la seule plus ancienne non payée ; corps `{ idCompte }`).
  - `encaissement refusé pour fonds insuffisants : le message s'affiche, l'échéancier ne change pas`.
  - `Engagements : accorde un prêt sans demande ; un refus d'endettement s'affiche` (400 `erreur` en haut du formulaire, 400 `champs` sous les champs, 201 → fiche du nouveau prêt).
  - `Engagements n'encaisse pas ; l'administrateur lit seulement`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (échéancier imprimable ; le reçu remplace l'échéancier dans la seule
  `zone-impression` ; la fiche mène au client et au compte de déblocage). **Step 4: Run** → PASS.

### Task 6: Page Recouvrement

**Files:** Create `views/Recouvrement.vue` ; Test `views/Recouvrement.spec.js`.

**Interfaces:**
- Consumes: `GET /echeances/en-retard` ; `regrouperParPret`, `bilan`, `TRANCHES` ; `GET /prets/{id}` puis `EncaissementEcheance.vue` (Tâche 5).

- [ ] **Step 1: Write the failing tests:**
  - `regroupe les impayés par prêt avec tranches et chiffres` (montant en retard, prêts, clients, montant par tranche ; plus ancien retard en premier).
  - `filtre par tranche et par client` (filtres locaux, sans nouvel appel).
  - `Finances : encaisse depuis la ligne puis la liste se recharge`.
  - `Engagements et administrateur : aucun encaissement` ; `aucun impayé : la page le dit`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (téléphone : une carte par prêt). **Step 4: Run** → PASS ; puis
  `npx vitest run` (tout), eslint, prettier, build.

## Phase B

### Task 7: Relances au serveur

**Files:**
- Create: `main/resources/db/migration/commun/V6__relances.sql`, `model/Relance.java`, `repository/RelanceRepository.java`, `dto/RelanceDTO.java`, `service/RelanceService.java`, `controller/RelanceController.java`
- Modify: `security/UtilisateurAutorise.java`, `security/SecurityConfig.java`, `service/UtilisateurDashboardService.java` (« … accorder un prêt ou relancer un impayé. »)
- Test: `integration/RelancesIntegrationTest.java`, `service/RelanceServiceTest.java`, `integration/MatriceDroitsIntegrationTest.java`

**Interfaces:**
- Produces:
  - Table `relances` : `id_relance` (identité), `id_pret` → `prets`, `id_echeance` → `echeances`, `date_relance`
    (timestamp), `canal` et `resultat` (varchar(20), contrôlés par CHECK), `date_promesse` (date), `montant_promis`
    (même type que les montants de `echeances`), `commentaire` (varchar(500)), `id_employe` → `employes` ; tout
    obligatoire sauf promesse, montant et commentaire ; index sur `(id_pret, date_relance)`.
  - `RelanceService` : `CANAUX` (APPEL, SMS, VISITE, COURRIER), `RESULTATS` (JOINT, INJOIGNABLE, PROMESSE, REFUS),
    `PROMESSE_MAX_JOURS = 90`, `COMMENTAIRE_MAX = 500` ;
    `Relance enregistrer(Long idPret, NouvelleRelance saisie, Long idEmployeAgent)` (@Transactional,
    @Audite `RELANCE_IMPAYE`) ; `List<RelanceDTO> relancesDuPret(Long idPret)` (404 si le prêt n'existe pas, la plus
    récente d'abord) ; `List<RelanceDTO> dernieres()` (la dernière relance de chaque prêt qui a aujourd'hui une échéance
    en retard) ; `static String etatPromesse(Relance r, LocalDate aujourdhui)` → `null` (pas une promesse),
    `"TENUE"` (échéance visée payée au plus tard à la date promise), `"NON_TENUE"` (date passée sinon), `"A_VENIR"`.
  - `public record NouvelleRelance(String canal, String resultat, LocalDate datePromesse, BigDecimal montantPromis, String commentaire)`.
  - `public record RelanceDTO(Long idRelance, Long idPret, String numeroPret, Long idClient, String nomClient, Long idEcheance, Integer numeroEcheance, LocalDateTime dateRelance, String canal, String resultat, LocalDate datePromesse, BigDecimal montantPromis, String etatPromesse, String commentaire, Long idAgent, String nomAgent)`.
  - Routes : `POST /api/prets/{id}/relances` (`RELANCER_IMPAYES`, 201 avec la relance), `GET /api/prets/{id}/relances`
    et `GET /api/relances/dernieres` (`CONSULTER_PRETS`) ; agent = `employeRattache` du compte connecté.
  - `UtilisateurAutorise.RELANCER_IMPAYES = "RELANCER_IMPAYES"`, dans l'ensemble de `ROLE_ENGAGEMENTS` seulement ;
    commentaire de `TABLE_PERMISSIONS` : décision du 2026-12-03 (les Engagements relancent).
  - Messages : prêt sans retard → « Ce prêt n'a aucune échéance en retard : il n'y a rien à relancer. » ; prêt
    remboursé → « Ce prêt est remboursé : il n'y a rien à relancer. » ; erreurs sous `canal`, `resultat`,
    `datePromesse`, `montantPromis`, `commentaire`.

- [ ] **Step 1: Write the failing tests**
  - `RelanceServiceTest.etatPromesse` : payée le jour promis → TENUE ; payée le lendemain → NON_TENUE ; non payée,
    promise aujourd'hui → A_VENIR ; non payée, promise hier → NON_TENUE ; résultat JOINT → `null`.
  - `RelancesIntegrationTest` (prêt accordé, puis échéances n°1 et n°2 datées de 40 et 10 jours plus tôt par `jdbc`, base de test seulement) :
    - `relanceAvecPromesseTenue` : Engagements, `{ canal: APPEL, resultat: PROMESSE, datePromesse: J+7, montantPromis, commentaire }` → 201, `etatPromesse` A_VENIR, `numeroEcheance` 1, `nomAgent` « Fotso Serge » ; les Finances lisent la liste (1 élément) ; après le paiement de la n°1 → TENUE ; une ligne `RELANCE_IMPAYE` au journal d'audit.
    - `promesseNonTenue` : promesse à J+1, puis `date_promesse` reculée à hier par `jdbc` → NON_TENUE, aussi dans `GET /api/relances/dernieres`.
    - `reglesDesRelances` : prêt sans retard → 400 ; PROMESSE sans date, à J+91, à hier → 400 `champs.datePromesse` ; JOINT avec date → 400 `champs.datePromesse` ; montant 0 → 400 `champs.montantPromis` ; canal « FAX » → 400 `champs.canal` ; commentaire de 501 caractères → 400 `champs.commentaire` ; prêt inconnu → 404.
    - `droitsDesRelances` : Finances et admin `POST` → 403 ; Secrétariat `GET` → 403 ; Finances `GET` → 200.
    - `dernieresRelancesDesPretsEnRetard` : deux relances sur un prêt → seule la plus récente ; un prêt remis à jour (n°1 et n°2 payées) n'y est plus.
  - `MatriceDroitsIntegrationTest` : `GET /api/prets/{id}/relances` et `GET /api/relances/dernieres` → ADMIN, ENG, FIN ; `POST /api/prets/{id}/relances` → ENG.
- [ ] **Step 2: Run** `-Dtest=RelanceServiceTest,RelancesIntegrationTest,MatriceDroitsIntegrationTest` → FAIL.
- [ ] **Step 3: Implement** (contrôleur sans dépôt ; règle des dates sur l'horloge du serveur).
- [ ] **Step 4: Run** → PASS ; puis la suite complète → tout vert ; puis `--jar`.

### Task 8: Relances dans le site

**Files:** Create `components/credit/FormulaireRelance.vue`, `components/credit/HistoriqueRelances.vue` ; Modify `views/Recouvrement.vue`, `components/credit/FichePret.vue`, `service/libelles.js`, `components/administration/ComptesPersonnel.vue`, `navigation.js` (résumé de Recouvrement) ; Test `views/Recouvrement.spec.js`, `views/Prets.spec.js`, `components/administration/ComptesPersonnel.spec.js`.

**Interfaces:**
- Consumes: routes de la Tâche 7 ; `RelanceDTO`.
- Produces: `libelles.js` : `canalRelance` (APPEL « Appel », SMS « SMS », VISITE « Visite », COURRIER « Courrier »),
  `resultatRelance` (JOINT « Client joint », INJOIGNABLE « Injoignable », PROMESSE « Promesse de paiement », REFUS
  « Refus de payer »), `etatPromesse` (A_VENIR « Promesse à venir » info, TENUE « Promesse tenue » bon, NON_TENUE
  « Promesse non tenue » critique), `CANAUX_RELANCE`, `RESULTATS_RELANCE` ; `FormulaireRelance.vue` : prop `pret`
  (`{ idPret, numeroPret, nomClient }`), émet `enregistree`.

- [ ] **Step 1: Write the failing tests:**
  - Recouvrement : `dernière relance et état de sa promesse sur chaque ligne ; filtres jamais relancé, promesse non tenue, promesse à venir`.
  - Recouvrement : `Engagements : relance avec promesse ; date et montant promis demandés seulement pour une promesse ; un refus du serveur s'affiche sous son champ`.
  - Recouvrement : `Finances et administrateur : pas de bouton Relancer`.
  - Prêts : `fiche : historique des relances, avec l'agent et l'état de chaque promesse`.
  - Comptes du personnel : l'aide du champ « Employé » dit qu'il faut un employé pour accorder des prêts et relancer les impayés.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS ; puis `npx vitest run` (tout), eslint, prettier, build.

## Fin

### Task 9: Vérification d'ensemble et documentation

- [ ] **Step 1:** site : `npx vitest run`, eslint, prettier, build → propres ; serveur : suite complète verte (déjà faite en Tâche 7).
- [ ] **Step 2:** copie jetable : base `verif_credit` restaurée depuis `scratchpad\sce_db-avant-journal-et-ml.dump` dans
  l'instance `pg-quatre-pages` (port 55432) ; jar sur le port 8090 (Flyway y applique V5 et V6, dans la copie
  seulement) ; Vite ; `essai.admin` par SQL dans la copie ; comptes d'essai Engagements (rattaché à un employé),
  Finances et, s'il faut une demande en attente, Secrétariat, créés par l'API ; une demande déposée par un client d'essai
  par l'API si la copie n'en a aucune en attente.
- [ ] **Step 3:** parcours Edge (`scratchpad\captures\credit.mjs`), bureau et téléphone, selon la partie « Vérification »
  de la spec ; aucune erreur de console imprévue, aucun débordement ; regarder les captures.
- [ ] **Step 4:** `GUIDE_FRONTEND.md` : pages et fichiers (partie 12), nouvelle partie 14 (éligibilité chiffrée, garanties,
  relances, droit `RELANCER_IMPAYES`) ; mémoire `frontend-decisions.md`.
- [ ] **Step 5:** tout arrêter (jar, Vite, instance PostgreSQL), supprimer la base jetable ; compte rendu en français,
  qui rappelle que V6 créera la table `relances` dans sce_db au prochain démarrage de l'application.
