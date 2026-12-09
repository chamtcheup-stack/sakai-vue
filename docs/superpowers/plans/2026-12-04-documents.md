# Documents : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ajouter au site du personnel la page Documents : chiffres, liste, fiche (fichier, champs lus, contrôle avec
la fiche du client, décision), dépôt d'un fichier ou d'un lot, essai de lecture et signalement des documents peu
fiables, sans changer le serveur.

**Architecture:** les règles de la page sont des fonctions pures et testées (`service/documents.js` : peu fiable, à
vérifier, chiffres, filtres, comparaison avec la fiche du client, contrôle des fichiers) ; la page suit Demandes de
prêt (liste derrière, fiche par l'adresse `?document=`) ; un composant `ChampsLus` affiche une lecture partout où elle
apparaît (fiche, dépôt d'un fichier, essai) ; le cadre de signalement sort de la Supervision dans un composant partagé.

**Tech Stack:** Vue 3.5, PrimeVue 4.5, Tailwind 4, Vitest 2.1 + @vue/test-utils (`fauxServeur`) ; serveur Spring Boot
4.1.2 inchangé (Tesseract par tess4j 5.19.0) ; parcours dans Edge par playwright-core.

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-04-documents-design.md`

## Global Constraints

- Le serveur ne change pas : ni route, ni droit, ni règle, ni fichier de `src/main`.
- Droits : lire `CONSULTER_DOCUMENTS` ; déposer, essayer, valider, rejeter `VERIFIER_DOCUMENTS` ; signaler `DETECTER_ANOMALIES` ; contrôle avec la fiche `CONSULTER_CLIENTS` ; lien vers un prêt `CONSULTER_PRETS`.
- Seuil « peu fiable » : 60 ; un illisible n'est jamais « peu fiable » ; un score absent s'affiche « non mesurée ».
- Lot : 20 fichiers au plus ; 10 Mo en tout par envoi ; PNG, JPEG, TIFF ou PDF ; délai d'attente du dépôt et de l'essai : 5 minutes (300 000 ms).
- Motif de rejet et type de document : 255 caractères au plus ; motif obligatoire.
- Textes au « vous », en français ; un état = icône + libellé (`Statut.vue`, `libelles.js`) ; dates par `service/format.js`.
- Mobile : toute grille commence par `grid-cols-1`.
- Essais sur une copie jetable de la base ; aucune donnée créée dans sce_db ; la page d'accueil du Secrétariat reste la Console de fraude.
- Pas de commit : l'utilisateur commite lui-même. `src/assets` (sous-module) n'est jamais modifié.

## Review Focus

- Fichier introuvable sur le disque du serveur (404 rendu en blob) : la fiche montre « Le fichier n'a pas pu être lu » et tout le reste. Test : Tâche 5.
- Document décidé entre-temps par un collègue : le refus 400 s'affiche, la fiche et la liste se relisent. Test : Tâche 5.
- Lot dont tous les fichiers sont refusés (réponse 200, `documentsEnregistres` 0) : chaque erreur s'affiche, aucun lien de fiche. Test : Tâche 6.
- 21 fichiers, ou plus de 10 Mo en tout, ou un `.docx` : refus dans la fenêtre, aucune requête. Test : Tâche 6.
- Lecture plus longue que 30 secondes : le dépôt et l'essai partent avec un délai de 300 000 ms. Test : Tâche 6.

## Fichiers

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Créer `service/documents.js`, `components/documents/SignalementPeuFiables.vue`, `components/documents/ChampsLus.vue`,
  `components/documents/ApercuFichier.vue`, `components/documents/FicheDocument.vue`,
  `components/documents/DepotDocuments.vue`, `components/documents/EssaiLecture.vue`, `views/Documents.vue`.
- Modifier `service/libelles.js`, `navigation.js`, `router/index.js`, `components/clients/FicheClient.vue`,
  `components/supervision/AlertesTechniques.vue`, `essais/fauxServeur.js`.
- Tests : créer `service/documents.spec.js`, `components/documents/SignalementPeuFiables.spec.js`,
  `views/Documents.spec.js` ; modifier `service/libelles.spec.js`, `navigation.spec.js`, `router/index.spec.js`,
  `views/Clients.spec.js`.

Essais et documentation : `<scratchpad>/outils/demarrer-essai-documents.ps1`, `<scratchpad>/captures/pieces-documents.mjs`,
`<scratchpad>/captures/documents.mjs` ; `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` ; mémoire `frontend-decisions.md`.

## Commandes

- Site (dans `frontend-bancaire`) : `npx vitest run <fichiers> --maxWorkers=2 --minWorkers=1` ; toute la suite :
  `npx vitest run --maxWorkers=2 --minWorkers=1` ; `npx eslint . --ext .vue,.js,.jsx,.cjs,.mjs --ignore-path .gitignore`
  (jamais le script `lint`, qui corrige) ; `npx prettier --check src` (seuls les 4 fichiers de `src/assets` sortent) ;
  `npx vite build`.
- Serveur : `bash <scratchpad>/outils/tester-srv4.sh documents --jar` (jar des essais, port 8090).
- Copie jetable : instance `<scratchpad>/pg-quatre-pages` (port 55432), base `verif_documents` restaurée depuis
  `<scratchpad>/sce_db-avant-journal-et-ml.dump`, comme `verif_credit`.

---

### Task 1: Tesseract lit-il sur ce poste ?

**Files:** Create `<scratchpad>/outils/demarrer-essai-documents.ps1` (copie de `demarrer-essai-credit.ps1`, base
`verif_documents`, stockage `--app.stockage.dossier-local=<scratchpad>/essai-documents/stockage`), `<scratchpad>/captures/pieces-documents.mjs`.

**Interfaces:**
- Produces: dans `<scratchpad>/essai-documents/pieces/` : `nette.png` (texte noir sur blanc, 28 px), `floue.png`
  (petit texte gris, flou CSS), `autre-nom.png` (nette, autre nom), `numerique.pdf` (`page.pdf()`), `abime.pdf` (les
  300 premiers octets de `numerique.pdf`). Chaque pièce porte « Type de document : Carte nationale d'identité »,
  « Nom : », « Prénom : », « Date de naissance : jj/mm/aaaa » (ceux d'un client de la copie, sauf `autre-nom.png`) et
  « Montant : 150 000 FCFA ». Comptes de la copie : `essai.admin` (SQL, pgcrypto, copie seulement), `essai.secretariat`,
  `essai.engagements` (API).

- [ ] **Step 1:** démarrer `pg-quatre-pages`, créer et restaurer `verif_documents`, construire le jar, lancer
  `demarrer-essai-documents.ps1`. Expected : « prêt en N s » ; Flyway applique V5 et V6 à la copie.
- [ ] **Step 2:** créer les comptes, puis fabriquer les pièces (`node pieces-documents.mjs`, Edge).
- [ ] **Step 3:** `POST /api/documents/extraire` en Secrétariat avec `nette.png`, `floue.png`, `numerique.pdf`,
  `abime.pdf`. Expected : `nette.png` → texte avec le nom du client, `scoreConfiance` ≥ 60, champs `nom`, `prenom`,
  `date_naissance`, `montant` ; `numerique.pdf` → 100 ; `floue.png` → une confiance plus basse (noter la valeur, la
  pièce est refaite plus floue s'il le faut pour passer sous 60) ; `abime.pdf` → erreur (400 ou 500), notée.
- [ ] **Step 4:** si la lecture échoue (bibliothèque, `tessdata`), arrêter le plan et le dire à l'utilisateur, sans
  changer le serveur. Sinon, noter les mesures dans le registre.

### Task 2: Règles de la page, libellés, menu et route

**Files:** Create `service/documents.js`, `views/Documents.vue` (titre seul, remplie en Tâche 4) ; Modify
`service/libelles.js`, `navigation.js`, `router/index.js`, `components/clients/FicheClient.vue` ; Test
`service/documents.spec.js`, `service/libelles.spec.js`, `navigation.spec.js`, `router/index.spec.js`, `views/Clients.spec.js`.

**Interfaces:**
- Produces (`service/documents.js`) :
  - `SEUIL_PEU_FIABLE = 60`, `FICHIERS_PAR_LOT_MAX = 20`, `TAILLE_MAX_ENVOI = 10_000_000` (octets ; la limite du
    serveur, 10 Mo, compte aussi l'enveloppe de la requête), `DELAI_LECTURE = 300_000`,
    `EXTENSIONS_ACCEPTEES = ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'pdf']`.
  - `peuFiable(document) → boolean` ; `aVerifier(document) → boolean` (statut `EN_ATTENTE`, `INCOMPLET`,
    `ECHEC_LECTURE`, ou absent).
  - `chiffresDocuments(documents) → { EN_ATTENTE, INCOMPLET, ECHEC_LECTURE, PEU_FIABLES, VALIDE, REJETE }` (nombres ;
    un statut absent compte en attente ; `PEU_FIABLES` : peu fiables en attente ou incomplets).
  - `filtrerDocuments(documents, { statut = 'A_VERIFIER', peuFiables = false }) → document[]` (`'A_VERIFIER'` : numéro
    croissant ; `'TOUS'` ou un code : numéro décroissant).
  - `normaliserNom(texte) → string` ; `lireDate(texte) → 'AAAA-MM-JJ' | null` (jj/mm/aaaa, séparateur `/`, `.` ou `-`,
    date réelle du calendrier).
  - `controleClient(champsConnus, client) → [{ champ, libelle, lu, fiche, etat }]` pour `nom`, `prenom`,
    `date_naissance` ; `etat` ∈ `CONCORDE`, `DIFFERE`, `NON_LU` (rien de lu), `A_VERIFIER` (date lue illisible, ou
    rien sur la fiche). Fiche : `client.nom`, `client.prenom`, `client.dateNaissanceCreation`.
  - `verifierFichiers(fichiers: File[]) → string` (`''` si tout va bien).
- Produces (`libelles.js`) : `statutDocument(code)` (`EN_ATTENTE` « En attente » attention, `INCOMPLET` « Incomplet »
  serieux, `ECHEC_LECTURE` « Illisible » critique, `VALIDE` « Validé » bon, `REJETE` « Rejeté » neutre ; absent →
  en attente) ; `STATUTS_DOCUMENT_PROPOSES` (`{ valeur, libelle }`, d'abord `A_VERIFIER` « À vérifier », puis les cinq
  statuts, puis `TOUS` « Tous ») ; `etatControle(code)` (`CONCORDE` « Concorde » bon, `DIFFERE` « Diffère » critique,
  `NON_LU` « Non lu » neutre, `A_VERIFIER` « À vérifier à l'œil » attention) ; `libelleChamp(cle)` (`nom` « Nom »,
  `prenom` « Prénom », `montant` « Montant », `date` « Date », `date_naissance` « Date de naissance », `typeDocument`
  « Type de document », autre clé telle quelle) ; `CHAMPS_A_TROUVER` (les cinq premiers, `{ valeur, libelle }`).
- Produces : page `{ nom: 'documents', chemin: '/documents', titre: 'Documents', icone: 'pi pi-file', droits:
  ['CONSULTER_DOCUMENTS'], section: 'quotidien', resume: 'Pièces des clients : dépôt, lecture automatique et
  vérification.' }`, après `fraude` ; `VUES.documents`. Adresses `/documents?document=<id>`, `?client=<id>`.

- [ ] **Step 1: Write the failing tests:**
  - documents : `peuFiable` vrai pour 59,9 en attente, faux pour 60, faux pour un illisible à 0, faux pour un score
    `null` ; jeu `n° 1 VALIDE 40`, `n° 3 EN_ATTENTE 59,9`, `n° 4 EN_ATTENTE null`, `n° 5 INCOMPLET 88`,
    `n° 8 ECHEC_LECTURE 0`, `n° 9 REJETE 95` → `chiffresDocuments` `{ EN_ATTENTE: 2, INCOMPLET: 1, ECHEC_LECTURE: 1,
    PEU_FIABLES: 1, VALIDE: 1, REJETE: 1 }` ; `filtrerDocuments` par défaut → n° 3, 4, 5, 8 ; `'TOUS'` → 9, 8, 5, 4,
    3, 1 ; `{ statut: 'TOUS', peuFiables: true }` → 3, 1.
  - comparaison : « MBALLA » / « Mballa » → `CONCORDE` ; « Hélène-Marie » / « helene marie » → `CONCORDE` ; « Ngo » /
    « Mballa » → `DIFFERE` ; nom absent → `NON_LU` ; « 12/03/1990 », « 12.03.1990 », « 12-03-1990 » / `1990-03-12` →
    `CONCORDE` ; « 12/03/90 » → `A_VERIFIER` ; « 31/02/1990 » → `A_VERIFIER` ; fiche sans date → `A_VERIFIER`.
  - fichiers : `[]` → « Choisissez au moins un fichier. » ; 21 fichiers → « Un envoi groupé contient au plus 20
    fichiers. » ; 10 000 001 octets en tout → « Les fichiers dépassent 10 Mo en tout : envoyez-les en plusieurs
    fois. » ; `note.docx` → « Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : note.docx. » ; `CNI.PDF`
    accepté.
  - libellés : les cinq statuts, un code inconnu tel quel, les quatre états du contrôle, `libelleChamp`.
  - navigation : 10 pages, `documents` après `fraude` dans « Banque au quotidien » avec `['CONSULTER_DOCUMENTS']`.
  - routeur : `/documents` ouvert au Secrétariat et aux Engagements, refusé aux Finances (retour au guichet) ;
    le Secrétariat arrive toujours sur `fraude`.
  - Clients : « Ses documents » (`/documents?client=5`) pour le Secrétariat, absent pour les Finances.
- [ ] **Step 2: Run** `npx vitest run src/service/documents.spec.js src/service/libelles.spec.js src/navigation.spec.js src/router src/views/Clients.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 3: Signalement des documents peu fiables, partagé

**Files:** Create `components/documents/SignalementPeuFiables.vue` ; Modify `components/supervision/AlertesTechniques.vue` ;
Test `components/documents/SignalementPeuFiables.spec.js`, `views/Supervision.spec.js` (inchangé, doit rester vert).

**Interfaces:**
- Produces: `SignalementPeuFiables.vue` : prop `aide` (String, facultatif, affiché sous le titre) ; émet `signale`
  (la réponse `{ seuil, documentsAnalyses, suspects, nouvellesAlertes }`). Contenu repris tel quel de la Supervision :
  titre « Documents peu fiables », seuil (60 au départ, 0 à 100), bouton « Chercher », ligne de résultat, dix suspects
  au plus ; refus → toast « Action impossible ». `AlertesTechniques.vue` l'utilise et ré-émet `actualiser` sur `signale`.

- [ ] **Step 1: Write the failing tests:** `envoie le seuil et dit ce qui a été trouvé` (`POST /dashboard/alertes/detecter-anomalies`,
  `params: { seuil: 45 }` ; « 7 document(s) analysé(s), 2 sous le seuil, 1 nouvelle(s) alerte(s). » ; `signale` émis) ;
  `un refus s'affiche sans rien casser` (403 → toast, pas de résultat).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** le fichier et `src/views/Supervision.spec.js` → PASS.

### Task 4: Page Documents : chiffres, filtres, liste

**Files:** Modify `views/Documents.vue` ; Test `views/Documents.spec.js` (même socle que `DemandesPret.spec.js`).

**Interfaces:**
- Consumes: `GET /documents` (`params: { idClient }` seulement quand l'adresse porte `?client=`), réponse = tableau de
  `DocumentDTO` ; `chiffresDocuments`, `filtrerDocuments`, `peuFiable`, `statutDocument`, `STATUTS_DOCUMENT_PROPOSES` ;
  `GET /clients/{id}` (nom du client filtré) ; `ChoixClient.vue` ; `SignalementPeuFiables.vue` (Tâche 3).
- Produces: `Documents.vue` ouvre `FicheDocument` (Tâche 5) quand l'adresse porte `?document=`, `DepotDocuments` et
  `EssaiLecture` (Tâche 6) par leurs boutons ; il les crée dans ces tâches. Fonction `recharger()` (liste + chiffres).
  `SignalementPeuFiables` y reçoit l'aide « Le serveur regarde tous les documents, décidés compris. Les alertes créées
  se lisent dans la Supervision. »

- [ ] **Step 1: Write the failing tests:**
  - `montre les documents à vérifier, le plus ancien d'abord, et les chiffres par statut` (tuiles En attente,
    Incomplets, Illisibles, Peu fiables à vérifier, Validés, Rejetés ; un seul `GET /documents`).
  - `marque peu fiable un document lu sous 60, et filtre sur les peu fiables` (« Peu fiable » à côté de 46 ; « non
    mesurée » pour un score `null`).
  - `filtre par statut dans le navigateur` (« Tous », « Rejeté » : aucun nouvel appel).
  - `filtre par client depuis l'adresse` (`?client=5` → `params: { idClient: 5 }`, nom du client, « Tous les clients »).
  - `Secrétariat : déposer, essayer une lecture et signaler` ; `Engagements : lecture seule, sans signalement` ;
    `administrateur : lecture et signalement`.
  - `une erreur de chargement s'affiche avec Réessayer`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (tableau sur grand écran, cartes sur téléphone ; colonnes n°, déposé
  le, client, type, fichier, confiance, statut ; pagination dans le navigateur). **Step 4: Run** → PASS.

### Task 5: Fiche d'un document : fichier, lecture, contrôle, décision

**Files:** Create `components/documents/ChampsLus.vue`, `components/documents/ApercuFichier.vue`,
`components/documents/FicheDocument.vue` ; Modify `views/Documents.vue` ; Test `views/Documents.spec.js`.

**Interfaces:**
- Consumes: `GET /documents/{id}` (`DocumentDTO` complet, avec `texte`) ; `GET /documents/{id}/fichier`
  (`responseType: 'blob'`) ; `GET /clients/{idClient}` ; `POST /documents/{id}/valider` ; `POST /documents/{id}/rejeter`
  `{ motif }` ; `controleClient`, `etatControle`, `libelleChamp`, `peuFiable`.
- Produces: `ChampsLus.vue` : props `scoreConfiance`, `statut` (facultatif), `champsConnus`, `champsInconnus`,
  `erreurs` (facultatif, champs manquants), `texte`, `sansChamps` (tableau de clés que l'appelant montre déjà) ;
  confiance « 46 / 100 » + « Peu fiable » ou « Lecture fiable » ou « non mesurée » ; texte lu replié par défaut.
  `ApercuFichier.vue` : props `idDocument`, `nomFichier` ; image, PDF dans un cadre, ou rien ; bouton « Télécharger » ;
  libère l'adresse du blob en quittant. `FicheDocument.vue` : prop `idDocument` ; émet `fermer` et `modifie`.

- [ ] **Step 1: Write the failing tests** (`URL.createObjectURL` et `revokeObjectURL` remplacés par `vi.fn`) :
  - `fiche : fichier affiché, confiance, champs reconnus, autres champs et texte lu`.
  - `compare le nom, le prénom et la date de naissance à la fiche du client` (Concorde, Diffère, Non lu).
  - `incomplet : rappelle qu'un champ demandé n'a pas été trouvé` ; `un illisible se décide aussi`.
  - `sans CONSULTER_CLIENTS, pas de contrôle, le reste s'affiche`.
  - `un fichier introuvable n'empêche pas la fiche` (404 → « Le fichier n'a pas pu être lu »).
  - `valide après confirmation` (`POST /documents/42/valider`, « Validé le 04/12/2026 », « par le compte n° 3 »,
    liste rechargée).
  - `rejette avec un motif obligatoire` (vide → erreur locale, aucun envoi ; 256 caractères impossibles ; puis `{ motif }`).
  - `document décidé ailleurs : le refus s'affiche et la fiche se relit` (400 puis nouveau `GET /documents/42`).
  - `Engagements : ni Valider ni Rejeter` ; `prêt : lien vers /prets?pret=12 avec CONSULTER_PRETS, sinon « prêt n° 12 »`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (deux colonnes dès `lg`, fichier au-dessus sur téléphone ;
  confirmation et rejet dans des `Dialog`, comme `FicheDemande`). **Step 4: Run** → PASS.

### Task 6: Dépôt d'un fichier ou d'un lot, essai de lecture

**Files:** Create `components/documents/DepotDocuments.vue`, `components/documents/EssaiLecture.vue` ; Modify
`views/Documents.vue`, `essais/fauxServeur.js` ; Test `views/Documents.spec.js`.

**Interfaces:**
- Consumes: `POST /documents/upload` (FormData : `file`, `idClient`, puis `idPret`, `typeDocument`, `requis` s'ils sont
  remplis ; 201 `DocumentEnregistre`) ; `POST /documents/lot` (FormData : `fichiers` répété, mêmes paramètres ; 201 ou
  200 `ResultatLot`) ; `POST /documents/extraire` (FormData : `fichier`, `requis` ; `ResultatAnalyse` =
  `{ extraction: { texte, champsConnus, champsInconnus }, erreurs, scoreConfiance }`) ; tous avec `timeout:
  DELAI_LECTURE` ; `verifierFichiers`, `CHAMPS_A_TROUVER` ; `ChampsLus.vue` ; `ChoixClient.vue`.
- Produces: `DepotDocuments.vue` : `v-model:visible`, props `idClient` (préremplissage, facultatif) et `types`
  (suggestions) ; émet `depose`. `EssaiLecture.vue` : `v-model:visible`. `fauxServeur` : `corps` garde une FormData
  telle quelle, et chaque appel note `delai` (`config.timeout`).

- [ ] **Step 1: Write the failing tests:**
  - `dépose un fichier : paramètres remplis seulement, résultat de la lecture, liste rechargée` (`corps.get('file')`,
    `idClient` « 5 », pas d'`idPret` ; `requis` « nom,date_naissance » ; `delai` 300 000 ; lien vers la fiche n° 43 ;
    champs manquants d'un incomplet).
  - `dépose un lot : le sort de chaque fichier` (`corps.getAll('fichiers')` de longueur 3 ; un enregistré, un illisible,
    un refusé avec son erreur).
  - `lot entièrement refusé : chaque erreur, aucun lien` (réponse 200, `documentsEnregistres` 0).
  - `refuse 21 fichiers, plus de 10 Mo ou un .docx sans rien envoyer`.
  - `le client est obligatoire ; celui de l'adresse est prérempli`.
  - `un refus du serveur s'affiche` (400 `champs.idClient` sous le client ; 404 du prêt en haut).
  - `essai de lecture : nom, montant et date cochés, au moins un, « rien n'a été enregistré »` (`requis`
    « nom,montant,date », `delai` 300 000).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (choix des fichiers par `<input type="file" multiple>` limité aux
  extensions acceptées ; « Envoyer » occupé pendant la lecture, avec « Lecture en cours… »). **Step 4: Run** → PASS.

### Task 7: Vérification complète, parcours dans Edge, guide

**Files:** Create `<scratchpad>/captures/documents.mjs` ; Modify `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md`
(partie 12 : la page et ses fichiers ; nouvelle partie « 15. Documents ») ; mémoire `frontend-decisions.md`.

- [ ] **Step 1:** toute la suite Vitest, eslint, prettier, `npx vite build`. Expected : tout vert, aucun avertissement
  nouveau ; aucun fichier de `src/main` plus récent que la spec (`find ../src/main -newer docs/superpowers/specs/2026-12-04-documents-design.md`
  vide).
- [ ] **Step 2:** parcours `documents.mjs` (Vite sur 5173, jar sur 8090, copie `verif_documents`), bureau 1366 px et
  téléphone 390 px, captures regardées une à une :
  - Secrétariat : dépose `nette.png` seule (type vide : lu sur la pièce), puis un lot `floue.png`, `autre-nom.png`,
    `numerique.pdf`, `abime.pdf` ; les chiffres bougent ; « Peu fiables à vérifier » compte la floue ;
  - fiche de la nette : trois « Concorde » ; fiche de `autre-nom.png` : « Diffère » ; aperçu image et PDF ;
  - valide la nette, rejette la floue avec un motif ; la décision ne revient pas ;
  - essai de lecture d'une pièce : rien de nouveau dans la liste ;
  - signale les peu fiables (seuil 60) ; l'administrateur les voit dans Supervision › Alertes techniques ;
  - Engagements et administrateur : page en lecture ; Finances : pas de menu Documents.
  Expected : aucun écart, aucune erreur dans la console du navigateur.
- [ ] **Step 3:** guide et mémoire ; arrêter Vite, le jar et l'instance PostgreSQL ; supprimer `verif_documents`.
