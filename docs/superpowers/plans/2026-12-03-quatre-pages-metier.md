# Quatre pages métier : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ajouter au site du personnel les pages Clients, Comptes et relevés, Guichet et Console de fraude, avec les trois
petits ajouts au serveur qu'elles demandent.

**Architecture:** côté serveur, une recherche sur `GET /api/comptes`, des alertes de fraude complétées par leur opération
(lecture JDBC dans `JdbcSourceTransactions`, le seul fichier du module fraude qui connaît les tables) et des messages au
« vous ». Côté site, une page Vue par sujet, une liste paginée par le serveur partagée (`useListeServeur`), et le
détail d'un client ou d'un compte ouvert par l'adresse (`?client=`, `?compte=`), donc imprimable et partageable.

**Tech Stack:** Spring Boot 4.1.2, Jackson 3, JDBC, tests d'intégration sur H2 ; Vue 3.5, PrimeVue 4.5, Tailwind 4,
Vitest 2.1 + @vue/test-utils.

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-03-quatre-pages-metier-design.md`

## Global Constraints

- Aucun droit nouveau ; `UtilisateurAutorise.TABLE_PERMISSIONS` et `SecurityConfig` ne changent pas.
- Le caissier (Finances) ne voit rien de l'analyse de fraude.
- Aucun bouton de suppression.
- Textes au « vous », en français ; montants en FCFA sans décimale (`service/format.js`) ; un état = icône + libellé (`Statut.vue`).
- Mobile : toute grille commence par `grid-cols-1` ; marges et `hidden` sur un cadre ou dans `styles/sce.css`.
- Contrôleurs via services ; aucune donnée créée par Claude dans sce_db ; essais sur une copie jetable.
- Pas de commit : l'utilisateur commite lui-même. `src/assets` (sous-module) n'est jamais modifié.

## Review Focus

- Rôle sans droit d'agir (Communication sur Clients, Engagements sur Comptes, Admin sur Guichet et Console) : aucune action proposée, la page reste lisible. Tests : Tâches 5, 6, 7, 8.
- Deux analystes sur la même alerte : la réponse 409 s'affiche et la liste se recharge. Test : Tâche 8.
- Alerte sans détail (opération introuvable, lecture JDBC en panne) : l'alerte reste visible, champs à « — ». Tests : Tâches 2 et 8.
- Montant vide, nul ou négatif au guichet : refusé avant l'envoi. Test : Tâche 7.
- Relevé avec une date de début après la date de fin : erreur du serveur sous le champ « Du ». Test : Tâche 6.

## Fichiers

Serveur (`c:\Users\Admin\Desktop\demo\src`) :
- Modifier `main/java/com/example/demo/service/CompteService.java` (recherche ; message de fermeture), `controller/CompteController.java` (paramètre).
- Créer `main/java/com/example/demo/fraude/OperationAlerte.java`.
- Modifier `fraude/SourceTransactions.java`, `fraude/JdbcSourceTransactions.java`, `fraude/AlerteFraudeDto.java`, `fraude/AlerteFraudeService.java`, `fraude/AlerteFraudeController.java`.
- Modifier les messages : `service/TransactionService.java`, `service/ComparateurService.java`, `service/AuditService.java`, `fraude/ClientServiceMl.java`.
- Tests : créer `test/java/com/example/demo/integration/PagesMetierIntegrationTest.java` ; modifier `fraude/PriseEnChargeAlerteTest.java`, `fraude/RepriseApresCoupureTest.java`, `integration/TempsReelIntegrationTest.java`.

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Modifier `navigation.js`, `router/index.js`, `layout/AppMenu.vue`, `service/libelles.js`, `styles/sce.css`.
- Créer `service/listes.js`, `components/ChoixClient.vue`, `components/ChoixCompte.vue`.
- Créer `views/Clients.vue`, `components/clients/FicheClient.vue`, `components/clients/FormulaireClient.vue`, `components/clients/MotDePasseClient.vue`.
- Créer `views/Comptes.vue`, `components/comptes/FicheCompte.vue`, `components/comptes/Releve.vue`, `components/comptes/OuvertureCompte.vue`.
- Créer `views/Guichet.vue`, `components/guichet/NouvelleOperation.vue`, `components/guichet/ListeOperations.vue`.
- Créer `views/ConsoleFraude.vue`, `components/fraude/CarteAlerte.vue`, `components/fraude/OutilsFraude.vue`.
- Tests : créer `views/Clients.spec.js`, `views/Comptes.spec.js`, `views/Guichet.spec.js`, `views/ConsoleFraude.spec.js`, `service/listes.spec.js` ; modifier `navigation.spec.js`, `router/index.spec.js`.

Documentation : `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` (sections 11 et 12) ; mémoire `frontend-decisions.md`.

## Commandes

- Serveur : copier `src`, `pom.xml` et `tessdata` dans le dossier jetable `scratchpad\srv4`, puis
  `cmd //c "C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.16\0daed3be3ebd1c706f0e69e8b07c6b73f5cc4ea3dfce72a8d0ec2e849ca2ddb0\bin\mvn.cmd -B -ntp -o -f <srv4>\pom.xml clean test -Dtest=<Classe> -Dsurefire.failIfNoSpecifiedTests=false"` ;
  la suite complète ajoute `-DargLine=-Dessai.mockaroo.dossier=C:/Users/Admin/Desktop/demo/donnees-mockaroo/generes`.
- Site (dans `frontend-bancaire`) : `npx vitest run <fichier>`, `npx eslint src --ext .vue,.js`,
  `npx prettier --check "src/**/*.{js,vue}"`, `npx vite build`.

---

### Task 1: Recherche des comptes

**Files:**
- Modify: `src/main/java/com/example/demo/service/CompteService.java` (`rechercher`, `fermer`)
- Modify: `src/main/java/com/example/demo/controller/CompteController.java` (`getAllComptes`)
- Test: `src/test/java/com/example/demo/integration/PagesMetierIntegrationTest.java` (étend `BaseIntegration`, mêmes annotations que `PresentationIntegrationTest`)

**Interfaces:**
- Produces: `GET /api/comptes?recherche=` ; `CompteService.rechercher(Authentication authentification, Long idClient, String statut, String typeCompte, String recherche, Pageable pageable)`.

- [ ] **Step 1: Write the failing tests** dans `PagesMetierIntegrationTest` :
  - `rechercheDesComptesParNumeroOuTitulaire` : client « Ndjock » « Zoé » (`creerClient`), deux comptes (`creerCompte`) ;
    `?recherche=` + 6 derniers chiffres du numéro du premier → exactement ce compte ; `?recherche=zoé NDJOCK` → les deux
    comptes ; `?recherche=introuvable-xyz` → liste vide et `X-Total-Count: 0` ; avec `&statut=BLOQUE` → vide.
  - `unClientNeTrouveQueSesComptes` : un autre client cherche le numéro du premier compte → liste vide.
  - `fermerUnCompteNonVideDitQuoiFaire` : `POST /api/comptes/{id}/fermer` sur un compte à 1000 → 400, message contenant « retirez ou virez ».
- [ ] **Step 2: Run** `-Dtest=PagesMetierIntegrationTest` → FAIL (paramètre ignoré, message au « tu »).
- [ ] **Step 3: Implement.** Chaque mot de `recherche` (séparés par des espaces) doit se trouver, sans tenir compte des
  majuscules, dans `numeroCompte`, `client.nom` ou `client.prenom` (ET entre les mots, OU entre les champs). Message de
  fermeture : « … : retirez ou virez cet argent avant de le fermer. »
- [ ] **Step 4: Run** → PASS.

### Task 2: Alertes de fraude complètes

**Files:**
- Create: `src/main/java/com/example/demo/fraude/OperationAlerte.java`
- Modify: `fraude/SourceTransactions.java`, `fraude/JdbcSourceTransactions.java`, `fraude/AlerteFraudeDto.java`, `fraude/AlerteFraudeService.java`, `fraude/AlerteFraudeController.java`
- Test: `PagesMetierIntegrationTest.java`, `integration/TempsReelIntegrationTest.java`, `fraude/PriseEnChargeAlerteTest.java`, `fraude/RepriseApresCoupureTest.java`

**Interfaces:**
- Produces:
  - `public record OperationAlerte(BigDecimal montant, String type, String sens, LocalDateTime date, String libelle, Long idCompte, String numeroCompte)`.
  - `SourceTransactions` : `Map<Long, OperationAlerte> operations(Collection<Long> idsTransactions)`,
    `Map<Long, String> nomsClients(Collection<Long> idsClients)` (« Nom Prénom », comme `ClientMapper.nomComplet`),
    `Map<Long, String> nomsUtilisateurs(Collection<Long> idsUtilisateurs)` (`utilisateur_dashboard.nom_utilisateur`).
    Liste vide → carte vide, sans requête. Sens absent (ancienne ligne) : déduit du type comme `TransactionService.sensDe`.
  - `AlerteFraudeDto` : trois composants ajoutés à la fin, `OperationAlerte operation, String nomClient, String nomAnalyste` ;
    fabrique `de(AlerteFraude a, OperationAlerte operation, String nomClient, String nomAnalyste)` (l'ancienne `de(a)` disparaît).
  - `AlerteFraudeService(AlerteFraudeRepository, FluxAlertesService, AuditService, ParametresFraude, SourceTransactions)` ;
    `public AlerteFraudeDto dto(AlerteFraude)` ; `public List<AlerteFraudeDto> dtos(List<AlerteFraude>)` (trois lectures
    groupées, jamais d'exception : en cas d'échec, `log.warn` et DTO sans détail). Toutes les diffusions (`notifier`,
    `notifierAvisMl`, `traiter`, `prendreEnCharge`) et toutes les réponses du contrôleur passent par là.
- Consumes: JSON de `GET /api/fraude/alertes` et des sujets `/topic/fraude/alertes` (Tâche 8).

- [ ] **Step 1: Write the failing tests**
  - `PagesMetierIntegrationTest.lesAlertesPortentLeurOperation` : client « Essomba » « Paul », compte à 900000, cinq retraits
    de 1000 par les Finances (règle de la rafale) ; attendre (jusqu'à 10 s) qu'une alerte du client apparaisse dans
    `GET /api/fraude/alertes` (Secrétariat) ; vérifier `operation.montant` = 1000, `operation.type` = « Retrait »,
    `operation.sens` = « DEBIT », `operation.numeroCompte` = numéro du compte, `operation.idCompte`, `nomClient` =
    « Essomba Paul », `nomAnalyste` nul ; après `prendre-en-charge` par le Secrétariat, la réponse porte `nomAnalyste` =
    `secretariat@integration.cm` (nom d'utilisateur du socle).
  - `TempsReelIntegrationTest.uneAlerteEtSaPriseEnChargeArriventEnDirect` : ajouter `alerte.operation.montant` = 1000 et
    `alerte.nomClient` = « Rafale Léa » ; sur la mise à jour, `nomAnalyste` = `secretariat@integration.cm`.
  - `PriseEnChargeAlerteTest.testerAlerteSansDetail` : `SourceTransactions` simulé qui lève une `RuntimeException` →
    `service.dto(alerte)` rend le DTO avec `operation`, `nomClient`, `nomAnalyste` nuls ; la prise en charge diffuse quand même.
- [ ] **Step 2: Run** les trois classes → FAIL (compilation : composants absents).
- [ ] **Step 3: Implement** ; mettre à jour les constructeurs dans `PriseEnChargeAlerteTest` (simulé) et
  `RepriseApresCoupureTest` (la `source` déjà présente) ; compléter le commentaire de tables de `JdbcSourceTransactions`
  (clients, comptes.numero_compte, utilisateur_dashboard).
- [ ] **Step 4: Run** `-Dtest=PagesMetierIntegrationTest,TempsReelIntegrationTest,PriseEnChargeAlerteTest,RepriseApresCoupureTest` → PASS.

### Task 3: Messages au « vous » et suite complète du serveur

**Files:**
- Modify: `TransactionService.java` (virement refusé au guichet), `ComparateurService.java` (`MESSAGE_NON_CONFIGURE`), `AuditService.java`, `ClientServiceMl.java`

- [ ] **Step 1: Implement** les textes :
  - virement au guichet : « Un virement est demandé par le client lui-même, depuis ses comptes (POST /api/comptes/virements) : le guichet enregistre les dépôts, versements et retraits. »
  - `MESSAGE_NON_CONFIGURE` : « Base cloud non configurée : renseignez app.migration.cloud.url, app.migration.cloud.utilisateur et app.migration.cloud.mot-de-passe dans secrets.properties. »
  - `AuditService` : « (renseignez app.fraude.utilisateur-systeme-id) » ; `ClientServiceMl` : « vérifiez qu'il est lancé (lancer_service.bat) ».
- [ ] **Step 2: Run** la suite complète → tout vert (312 tests avant ce travail, plus les nouveaux) ; puis `package -DskipTests` pour le jar des essais.

### Task 4: Plan du site, menu et libellés

**Files:**
- Modify: `src/navigation.js`, `src/router/index.js`, `src/layout/AppMenu.vue`, `src/service/libelles.js`
- Create: `src/service/listes.js`
- Test: `src/navigation.spec.js`, `src/router/index.spec.js`, `src/service/listes.spec.js`

**Interfaces:**
- Produces:
  - `PAGES` : chaque page reçoit `section` (`'tableaux'` ou `'quotidien'`). Nouvelles pages :
    `clients` (`/clients`, « Clients », `pi pi-users`, `['CONSULTER_CLIENTS']`),
    `comptes` (`/comptes`, « Comptes et relevés », `pi pi-wallet`, `['CONSULTER_COMPTES']`),
    `guichet` (`/guichet`, « Guichet », `pi pi-money-bill`, `['FAIRE_OPERATIONS', 'CONSULTER_OPERATIONS']`),
    `fraude` (`/fraude`, « Console de fraude », `pi pi-shield`, `['CONSULTER_FRAUDE']`).
  - `SECTIONS = [{ code: 'tableaux', titre: 'Tableaux de bord' }, { code: 'quotidien', titre: 'Banque au quotidien' }]` ;
    `menuPour(peut)` → `[{ titre, pages }]` sans section vide ; `ORDRE_ACCUEIL = ['supervision', 'fraude', 'guichet', 'sce']` ;
    `pageDAccueil(peut)` = première page permise de cet ordre, sinon la première page permise.
  - `libelles.js` : `statutCompte` (ACTIF « Actif » bon, BLOQUE « Bloqué » critique, FERME « Fermé » neutre ; vide = actif),
    `statutOperation` (VALIDEE « Validée » bon, ANNULEE « Annulée » neutre), `sensOperation` (DEBIT « Débit », CREDIT « Crédit »),
    `niveauRisque` (ELEVE « Élevé » critique, MOYEN « Moyen » attention), `statutAlerte` (« Nouvelle » attention,
    « En revue » info, « Confirmée » « Fraude confirmée » critique, « Faux positif » bon),
    `origineDetection` (REGLES « Règles », ML « Modèle », REGLES+ML « Règles et modèle »),
    `typeModele` (ANOMALIE « Détecteur d’anomalies », SUPERVISE « Modèle supervisé »).
  - `useListeServeur(chemin, { taille = 20, tri = null, filtres = () => ({}) })` → objet réactif
    `{ lignes, total, premiere, taille, tri, chargement, erreur }` et fonctions `charger()`, `recommencer()` (page 1),
    `surPage({ first, rows })`, `surTri({ sortField, sortOrder })` ; envoie `page`, `taille`, `tri` (« champ,asc|desc »)
    et les filtres non vides ; `total` lu par `total()` de `http.js` ; une réponse en retard ne remplace pas une plus récente.

- [ ] **Step 1: Write the failing tests**
  - navigation : menus et accueil par rôle (admin → `supervision`, secrétariat → `fraude`, finances → `guichet`,
    engagements → `sce`, communication → `sce` ; la communication voit « Clients » mais ni « Comptes et relevés » ni « Guichet »).
  - routeur : `/guichet` refusé à l'engagement (retour à l'accueil), permis à l'admin (lecture) et aux finances.
  - listes : paramètres envoyés (`page: 0, taille: 20`, filtres vides absents), `surPage({ first: 40, rows: 20 })` → `page: 2`,
    `surTri({ sortField: 'nom', sortOrder: -1 })` → `tri: 'nom,desc'`, `recommencer()` → `page: 0`, réponse en retard ignorée.
- [ ] **Step 2: Run** `npx vitest run src/navigation.spec.js src/router src/service/listes.spec.js` → FAIL.
- [ ] **Step 3: Implement** (les quatre vues peuvent être de simples gabarits ici ; le routeur les charge à la demande).
- [ ] **Step 4: Run** → PASS.

### Task 5: Page Clients

**Files:** Create `views/Clients.vue`, `components/clients/FicheClient.vue`, `components/clients/FormulaireClient.vue`,
`components/clients/MotDePasseClient.vue`, `components/ChoixClient.vue` ; Test `views/Clients.spec.js`.

**Interfaces:**
- Consumes: `useListeServeur('/clients', …)` ; `GET /clients/{id}`, `GET /comptes?idClient=`, `POST /clients`, `PUT /clients/{id}`,
  `POST /clients/{id}/mot-de-passe` `{ nouveauMotDePasse }`, `GET /agences`, `GET /employes` (formulaire seulement),
  `GET /sce/presentation` (villes du filtre).
- Produces: `ChoixClient.vue` (v-model = client `{ idClient, nomComplet, … }`, props `inputId`, `invalid` ; cherche par
  `GET /clients?recherche=&taille=10`) ; adresse `/clients?client=<id>`.

- [ ] **Step 1: Write the failing tests** (`views/Clients.spec.js`, même socle que `Supervision.spec.js`) :
  - `liste les clients page par page et cherche par le texte saisi` : `X-Total-Count: 45` → « 45 clients » ; recherche
    « mballa » → appel avec `recherche: 'mballa', page: 0`.
  - `cache revenus et charges sans CONSULTER_REVENUS, et le bouton d'inscription sans GERER_CLIENTS` (Communication).
  - `inscrit un client : l'erreur du serveur s'affiche sous son champ` : 400 `champs.email` → texte sous `#email-client` ;
    puis 201 → fenêtre fermée, liste rechargée. Corps : `typeClient`, `nom`, `prenom`, `email`, `agence: { idAgence }`,
    `conseiller: { idEmploye } | null`, `revenuMensuel`, `chargesMensuelles` ; pièce d'identité envoyée seulement si saisie.
  - `ouvre la fiche d'un client avec ses comptes` : `?client=5` → `GET /clients/5`, `GET /comptes` avec `idClient: 5`,
    lien vers `/comptes?compte=<id>`.
  - `seul l'administrateur donne un nouveau mot de passe à un client` : corps `{ nouveauMotDePasse }`, 204 → message de réussite.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Entreprise : « Raison sociale », pas de prénom, « Date de création ».
  Agence obligatoire (contrôle local avant l'envoi). **Step 4: Run** → PASS.

### Task 6: Page Comptes et relevés

**Files:** Create `views/Comptes.vue`, `components/comptes/FicheCompte.vue`, `components/comptes/Releve.vue`,
`components/comptes/OuvertureCompte.vue`, `components/ChoixCompte.vue` ; Modify `styles/sce.css` (impression) ; Test `views/Comptes.spec.js`.

**Interfaces:**
- Consumes: `useListeServeur('/comptes', …)` (`recherche`, `statut`, `typeCompte`, `idClient`) ; `GET /comptes/{id}`,
  `GET /comptes/{id}/releve?du=&au=`, `POST /comptes`, `PUT /comptes/{id}` (`typeCompte`, `devise`),
  `POST /comptes/{id}/bloquer|debloquer|fermer` ; `ChoixClient.vue`.
- Produces: `ChoixCompte.vue` (v-model = compte `CompteDTO`, props `inputId`, `invalid` ; `GET /comptes?recherche=&taille=10`) ;
  adresses `/comptes?compte=<id>`, `/comptes?client=<id>`.

- [ ] **Step 1: Write the failing tests:**
  - `cherche un compte par numéro ou titulaire et filtre par statut`.
  - `fiche et relevé : soldes, totaux, lignes et période` : ligne `ANNULEE` → « Annulée » ; période « 3 derniers mois » →
    `du`/`au` envoyés.
  - `relevé : une date de début après la date de fin est refusée sous le champ` (400 `champs.du`).
  - `Finances : bloque après confirmation ; un refus du serveur s'affiche` (fermeture → message « retirez ou virez »).
  - `lecture seule sans GERER_COMPTES` (Engagements : ni ouverture, ni actions).
  - `ouvre un compte pour un client choisi avec un dépôt initial` : corps `{ client: { idClient }, typeCompte: 'Courant', devise: 'XAF', solde: 50000 }` → la fiche du nouveau compte s'ouvre.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (types proposés : Courant, Épargne ; devise XAF par défaut ;
  « Imprimer » = `window.print()` avec une feuille d'impression qui ne garde que le relevé ; la fiche du compte mène au
  titulaire `/clients?client=` et, avec `FAIRE_OPERATIONS`, au guichet `/guichet?compte=`). **Step 4: Run** → PASS.

### Task 7: Page Guichet

**Files:** Create `views/Guichet.vue`, `components/guichet/NouvelleOperation.vue`, `components/guichet/ListeOperations.vue` ; Test `views/Guichet.spec.js`.

**Interfaces:**
- Consumes: `ChoixCompte.vue` ; `POST /transactions` `{ compte: { idCompte }, typeTransaction: 'Dépôt'|'Retrait', montant, libelle? }` ;
  `GET /comptes/{id}` (nouveau solde) ; `useListeServeur('/transactions', …)` (`idCompte`, `type`, `statut`, `du`, `au`,
  tri par défaut `dateTransaction,desc`) ; `POST /transactions/{id}/annuler` `{ motif }`.

- [ ] **Step 1: Write the failing tests:**
  - `dépôt confirmé puis reçu avec le nouveau solde` (`?compte=12` présélectionne le compte).
  - `retrait refusé pour fonds insuffisants : le message du serveur s'affiche`.
  - `montant vide ou nul : refusé avant l'envoi` (aucun `POST /transactions`).
  - `compte bloqué : aucune opération proposée, la raison est dite`.
  - `annule une opération avec un motif obligatoire` (motif vide → erreur locale, aucun envoi ; puis `{ motif }` envoyé).
  - `l'administrateur voit les opérations sans pouvoir en saisir ni en annuler`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 8: Console de fraude

**Files:** Create `views/ConsoleFraude.vue`, `components/fraude/CarteAlerte.vue`, `components/fraude/OutilsFraude.vue` ; Test `views/ConsoleFraude.spec.js`.

**Interfaces:**
- Consumes: `GET /fraude/alertes`, `GET /fraude/statistiques`, `GET /fraude/connexion-ml`,
  `POST /fraude/alertes/{id}/prendre-en-charge`, `POST /fraude/alertes/{id}/traiter` `{ decision: 'Confirmée'|'Faux positif' }`,
  `POST /fraude/analyser/{idTransaction}` (200 alerte ou 204), `POST /fraude/rattrapage?minutes=` ;
  `useDirect({ '/topic/fraude/alertes': …, '/topic/fraude/connexion-ml': … }, { surReprise })` ;
  messages `{ evenement: 'alerte_fraude'|'alerte_fraude_maj', alerte }` et `{ evenement: 'connexion'|'reprise', reprises, connexion }`.

- [ ] **Step 1: Write the failing tests** (direct simulé comme dans `Supervision.spec.js`) :
  - `alertes ouvertes, les plus urgentes d'abord, avec leur opération` (tri score décroissant puis date ; nom du client,
    montant, numéro du compte, motifs, niveau avec libellé).
  - `une alerte sans détail reste visible` (`operation: null`, `nomClient: null` → « — »).
  - `une nouvelle alerte arrive en direct et les chiffres se rechargent`.
  - `traitée ailleurs, l'alerte disparaît ; prise ailleurs, elle montre l'analyste`.
  - `Secrétariat : prend en charge, puis confirme après la boîte de dialogue`.
  - `alerte déjà prise par un autre analyste : le refus s'affiche et la liste se recharge` (409).
  - `administrateur : lecture seule, sans outils`.
  - `outils : analyse d'une opération (204 : aucune alerte) et rattrapage sur 60 minutes`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (chaque alerte mène à la fiche du client `/clients?client=` et au
  relevé du compte `/comptes?compte=`, selon les droits ; la boîte de décision rappelle que la décision est définitive et
  sert d'exemple au modèle supervisé). **Step 4: Run** → PASS.

### Task 9: Vérification d'ensemble et documentation

- [ ] **Step 1:** `npx vitest run` (tout), `npx eslint src --ext .vue,.js`, `npx prettier --check "src/**/*.{js,vue}"`, `npx vite build` → tout propre, sans avertissement.
- [ ] **Step 2:** copie jetable : base `verif_quatre_pages` restaurée depuis `scratchpad\sce_db-avant-journal-et-ml.dump` dans
  l'instance `pg-etape0` (port 55432), jar sur le port 8090, Vite ; compte `essai.admin` dans la copie seulement ; comptes
  Secrétariat et Finances créés par l'API.
- [ ] **Step 3:** parcours Edge (`scratchpad\captures\quatre-pages.mjs`, lancé depuis PowerShell), bureau et téléphone :
  inscription d'un client, ouverture d'un compte avec dépôt, opérations au guichet jusqu'à une alerte, alerte reçue en
  direct sur la console du Secrétariat, prise en charge et décision, relevé et impression ; vues de l'administrateur ;
  aucune erreur de console, aucun débordement, aucune réponse 4xx ou 5xx imprévue. Regarder les captures.
- [ ] **Step 4:** `GUIDE_FRONTEND.md` (pages, recherche des comptes, champs ajoutés aux alertes) ; mémoire `frontend-decisions.md`.
- [ ] **Step 5:** tout arrêter (jar, Vite, instance PostgreSQL), supprimer la base jetable ; compte rendu en français.
