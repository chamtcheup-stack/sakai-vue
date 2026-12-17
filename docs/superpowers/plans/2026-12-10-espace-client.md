# Espace client : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ouvrir le site aux clients de la banque : connexion à deux espaces, un menu et des pages propres au client
(accueil, comptes et relevés, virement, mon compte ; puis demandes de prêt, prêts, documents), sur les routes que le
serveur leur ouvre déjà.

**Architecture:** chaque page du plan du site appartient au personnel ou au client (`client: true`) ; le menu, la page
d'accueil et la garde des pages choisissent d'après `estClient`, jamais d'après `peut()` pour un client. Les pages du
client sont des vues à part, avec de petites fiches propres ; elles réutilisent `Releve`, `Echeancier`,
`ApercuFichier` et les formulaires `NouvelleDemande` et `AnnulationDemande`, qui gagnent un mode client. Les aides
communes aux pages du client vivent dans `service/espaceClient.js`.

**Tech Stack:** Vue 3.5, PrimeVue 4.5, Tailwind 4, Vitest 2.1 + @vue/test-utils (`fauxServeur`) ; parcours dans Edge
par playwright-core ; serveur Spring Boot inchangé (jar des essais construit par `tester-srv4.sh`).

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-10-espace-client-design.md`

## Global Constraints

- Serveur inchangé : aucune route nouvelle, aucune migration ; aucune donnée créée dans sce_db ; essais sur une copie jetable.
- Ne pas modifier `components/credit/FichePret.vue`, `components/credit/FormulaireGarantie.vue`, `service/libelles.js` (non commités par l'utilisateur) ; jamais `src/assets`.
- Un client : `session.profil.type === 'CLIENT'`, `actionsDashboard: []`. Ses pages portent `client: true` et `droits: []` et s'ouvrent par l'espace ; une page du personnel ne s'ouvre jamais à un client, ni l'inverse.
- Le site n'envoie jamais `idClient` pour un client, et ne montre jamais le titulaire ni le solde d'un compte destinataire.
- Rien n'est écrit dans le navigateur (ni `localStorage` ni `sessionStorage`) ; F5 déconnecte.
- Un virement ne part que d'un clic sur « Confirmer le virement » ; le mot de passe saisi est effacé après chaque envoi.
- Textes au « vous », en français, apostrophe typographique ’ comme le reste du site ; erreurs du serveur sous leur champ (`useFormulaire`) ; toute grille commence par `grid-cols-1`.
- Montants saisis comme au guichet (`InputNumber` entier, `locale="fr-FR"`, suffixe `unite(devise)`), affichés par `montant(valeur, devise)`.
- Pages du personnel : comportement inchangé ; leurs tests restent verts. Seuls `navigation.spec.js`, `router/index.spec.js`, `views/Connexion.spec.js` et `components/MonCompte.spec.js` changent (ajouts, et l'essai « pas de choix d'espace » remplacé).
- Pas de commit : l'utilisateur commite lui-même. Secrets jamais affichés.

## Review Focus

- Réponse perdue pendant un virement (délai dépassé, 502 ou 504) : on ne sait pas s'il est passé ; la page revient à la saisie, relit les comptes et dit « Vérifiez vos dernières opérations avant de recommencer : le virement a pu être enregistré. » ; rien n'est renvoyé. Test : Tâche 5.
- Session expirée sur la confirmation (le virement répond 401) : un seul envoi, la session se ferme, le mot de passe saisi est effacé. Test : Tâche 5.
- Adresse de retour d'un autre espace : `?retour=/supervision` présélectionne « Personnel de la banque », `?retour=/mon-espace` présélectionne « Client » ; un membre du personnel qui se connecte avec `?retour=/mon-espace` arrive sur sa propre page d'accueil. Test : Tâche 2.
- Dépôt d'un document qui prend des minutes : la requête porte `DELAI_LECTURE` (300 000 ms), le bouton reste occupé et un second envoi ne part pas. Test : Tâche 11.
- Échéance en partie payée et passée : elle compte en retard, et « Reste dû » et la prochaine échéance utilisent son reste (`resteEcheance`), sur la fiche du prêt comme sur l'accueil. Test : Tâches 10 et 12.

## Fichiers

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Étape 1 : créer `service/espaceClient.js` (+ `.spec.js`), `views/MonEspace.vue`, `views/MesComptes.vue`,
  `views/Virement.vue` (+ un `.spec.js` par vue) ; modifier `navigation.js`, `router/index.js`, `layout/AppMenu.vue`,
  `layout/AppLayout.vue`, `views/Connexion.vue`, `components/MonCompte.vue`, `essais/fauxServeur.js` ; tests
  `navigation.spec.js`, `router/index.spec.js`, `views/Connexion.spec.js`, `components/MonCompte.spec.js`.
- Étape 2 : créer `views/MesDemandes.vue`, `views/MesPrets.vue`, `views/MesDocuments.vue` (+ `.spec.js`),
  `components/client/MaDemande.vue`, `MonPret.vue`, `DepotClient.vue`, `MonDocument.vue`, `ResumeCredit.vue`,
  `ResumeDocuments.vue` ; modifier `components/credit/NouvelleDemande.vue`, `components/credit/AnnulationDemande.vue`,
  `views/MonEspace.vue`, `service/espaceClient.js`, `navigation.js`, `router/index.js`.

Essais et documentation : `<scratchpad>/outils/demarrer-essai-espace.ps1`, `<scratchpad>/captures/espace-client.mjs` ;
`c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` ; mémoire `frontend-decisions.md`.

## Commandes

- Site (dans `frontend-bancaire`) : `npx vitest run <fichiers> --maxWorkers=2 --minWorkers=1` ; toute la suite :
  `npx vitest run --maxWorkers=2 --minWorkers=1` ; `npx eslint . --ext .vue,.js,.jsx,.cjs,.mjs --ignore-path .gitignore`
  (jamais le script `lint`, qui corrige) ; `npx prettier --check src` (seuls les 4 fichiers de `src/assets` sortent) ;
  `npx vite build`.
- Jar des essais : `bash <scratchpad>/outils/tester-srv4.sh espace --jar` (serveur inchangé ; reconstruit pour être sûr
  de sa version).
- Copie jetable : instance `<scratchpad>/pg-modeles` (port 55433, démarrée hors bac à sable), base `verif_espace_client`
  restaurée depuis `<scratchpad>/base-mockaroo-essai.dump` ; backend sur 8090 par `demarrer-essai-espace.ps1` (copie de
  `demarrer-essai-credit2.ps1` faite par un petit script Python, sans l'afficher, base remplacée) ; Vite avec
  `SCE_BACKEND=http://localhost:8090`.

---

## Étape 1 : connexion, accueil, comptes, virement, mon compte

### Task 1: Le client a son espace : plan du site, garde, menu

**Files:** Modify `navigation.js`, `router/index.js`, `layout/AppMenu.vue`, `layout/AppLayout.vue`,
`essais/fauxServeur.js` ; Create `views/MonEspace.vue` ; Test `navigation.spec.js`, `router/index.spec.js`.

**Interfaces:**
- Produces:
  - `SECTIONS` gagne `{ code: 'monEspace', titre: 'Mon espace' }` (après `credit`).
  - `PAGES` gagne `{ nom: 'espace', chemin: '/mon-espace', titre: 'Accueil', icone: 'pi pi-home', droits: [], section:
    'monEspace', client: true, resume: 'Vos comptes, leurs soldes et vos dernières opérations.' }` ; les pages du
    personnel n'ont pas de clé `client`.
  - `pagesPour(peut, client = false)` : pour un client, les pages `client: true` seules (`peut` ignoré) ; sinon, les
    pages sans `client` que `peut(...page.droits)` permet. `menuPour(peut, client = false)` et
    `pageDAccueil(peut, client = false)` suivent (client → la page `espace`).
  - `pagePourChemin(adresse)` → la page dont le `chemin` est l'adresse sans sa partie `?…` ou `#…`, sinon `undefined`
    (adresse absente comprise).
  - Routeur : `meta: { titre, droits, page, client: page.client === true }` ; `garde` : `accueil` →
    `{ name: pageDAccueil(peut, estClient.value).nom }` ; `estClient.value !== meta.client` → `{ name: 'accueil' }` ;
    page du client permise au client, page du personnel selon `peut(...droits)` comme aujourd'hui.
  - `AppMenu.vue` : `menuPour(peut, estClient.value)` ; `AppLayout.vue` : `avecMenu` sur `pagesPour(peut, estClient.value)`.
  - `fauxServeur.profilClient(client = {})` → `{ type: 'CLIENT', id: 7, email: 'client@exemple.test', role:
    'ROLE_CLIENT', nomAffiche: 'Client Essai', actionsDashboard: [], client }`.
  - `views/MonEspace.vue` : titre « Bonjour, {nomAffiche} » (le contenu vient à la Tâche 3).

- [ ] **Step 1: Write the failing tests:**
  - navigation : `pages du client : les siennes seulement, quels que soient les droits` (`pagesPour(peutAvec(new
    Set(['CONSULTER_COMPTES'])), true)` égale `PAGES.filter((p) => p.client)`, sans `sce` ; `pageDAccueil(…, true).nom`
    `'espace'` ; `menuPour(peutAvec(new Set()), true)` → `[['Mon espace', ['espace']]]`) ; `pagePourChemin : la page
    d'une adresse` (`'/supervision?onglet=journal'` → `supervision`, `'/mon-espace#haut'` → `client: true`,
    `'/nulle/part'` et `undefined` → `undefined`) ; le test « plan du site » compare `PAGES.filter((p) =>
    !p.client)` aux 11 noms d'aujourd'hui, `PAGES.filter((p) => p.client).map((p) => [p.nom, p.chemin, p.titre,
    p.icone, p.section])` à `[['espace', '/mon-espace', 'Accueil', 'pi pi-home', 'monEspace']]`, et les titres de
    `SECTIONS` à `['Tableaux de bord', 'Banque au quotidien', 'Crédit', 'Mon espace']`. Les essais par rôle ne changent
    pas.
  - garde (aide `entrerClient()` : `POST /auth/client/connexion`, `GET /moi` → `profilClient()`) : `envoie le client sur
    son accueil et lui refuse chaque page du personnel` (`aller('/')` → `{ name: 'espace' }` ; `/mon-espace` permis ;
    chaque `PAGES.filter((p) => !p.client)` → `ACCUEIL`, `/sce` compris) ; `refuse chaque page du client au personnel`
    (administrateur : chaque page `client` → `ACCUEIL`, `/` → `supervision`) ; `déjà connecté, le client qui ouvre la
    connexion revient à l'accueil`.
- [ ] **Step 2: Run** `npx vitest run src/navigation.spec.js src/router/index.spec.js --maxWorkers=2 --minWorkers=1` → FAIL
  (`pagePourChemin` absent, `/` mène le client sur `sce`).
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS, avec les essais du personnel inchangés.

### Task 2: Connexion à deux espaces

**Files:** Modify `views/Connexion.vue` ; Test `views/Connexion.spec.js`.

**Interfaces:**
- Consumes: `pagePourChemin` (Tâche 1) ; `connecter`, `dernierEspace`, `ESPACE_CLIENT`, `ESPACE_PERSONNEL` (`session.js`).
- Produces: un `SelectButton` `aria-label="Espace"` à deux boutons, « Client » et « Personnel de la banque », lié à
  `espace`. Valeur de départ : la page de l'adresse de retour valable (celle de `destination()`) → `ESPACE_CLIENT` si
  elle est `client`, sinon `ESPACE_PERSONNEL` ; sans page, `dernierEspace.value`. Changer d'espace appelle `vider()` et
  garde la saisie. `connecter(espace.value, …)`. Textes :

  | | Client | Personnel (inchangé) |
  |---|---|---|
  | Bandeau | « Vos comptes, vos virements et vos prêts, au même endroit. » | « Supervision et chiffres de la banque, pour le personnel de la SCE. » |
  | Sous-titre | « Espace client : identifiez-vous avec l’adresse e-mail donnée à votre agence. » | « Espace du personnel : identifiez-vous avec votre adresse e-mail professionnelle. » |
  | Aide | « Après 5 essais incorrects, la connexion est bloquée 15 minutes. Mot de passe oublié : adressez-vous à votre agence. » | « … adressez-vous à l’administrateur. » |

  Refus 401 : « Adresse e-mail ou mot de passe incorrect. Vérifiez aussi l’espace choisi : client ou personnel de la
  banque. » Le commentaire « Le site ne s'ouvre pour l'instant qu'au personnel » disparaît.

- [ ] **Step 1: Write the failing tests** (`beforeEach` : `dernierEspace.value = ESPACE_CLIENT` ; le faux serveur répond
  aussi à `POST /auth/client/connexion` ; les essais existants du personnel choisissent « Personnel de la banque », sauf
  quand l'adresse de retour le présélectionne) :
  - `propose les deux espaces, Client d'abord` (remplace « pas de choix d'espace » : « Client » `aria-pressed="true"`,
    texte client ; envoi → `POST /auth/client/connexion` `{ email, motDePasseSaisi }` ; arrivée sur `/mon-espace`).
  - `espace du personnel : ses textes et sa route` (clic → textes du personnel ; `POST /auth/dashboard/connexion` ;
    arrivée sur `/sce`).
  - `présélectionne l'espace de la page demandée` (`?retour=/supervision` → « Personnel de la banque » ;
    `?retour=/mon-espace` → « Client » ; puis, après le choix « Personnel de la banque » et une connexion des Finances,
    arrivée sur `/sce`).
  - `sans page demandée, reprend le dernier espace utilisé` (`dernierEspace.value = ESPACE_PERSONNEL`).
  - `changer d'espace efface le message et garde la saisie` (après un 401).
  - Le test du 401 attend aussi « Vérifiez aussi l’espace choisi : client ou personnel de la banque. »
- [ ] **Step 2: Run** `npx vitest run src/views/Connexion.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 3: Accueil du client : comptes et dernières opérations

**Files:** Create `service/espaceClient.js`, `service/espaceClient.spec.js` ; Modify `views/MonEspace.vue` ; Test
`views/MonEspace.spec.js`.

**Interfaces:**
- Produces (`espaceClient.js`) :
  - `entierPositif(valeur) → number | null` (celui des vues du personnel) ;
  - `estActif(compte) → boolean` : `(compte?.statut || 'ACTIF').toUpperCase() === 'ACTIF'` ;
  - `totalDesComptes(comptes) → { montant: number, devise: string } | null` : comptes non `FERME` (casse ignorée) ; `null`
    s'il en reste moins de deux ou si leurs devises diffèrent (devise absente = `'XAF'`) ;
  - `montantSigne(operation, devise = 'XAF') → string` : `'+ '` pour `CREDIT`, `'− '` (U+2212) pour `DEBIT`, puis
    `montant(operation.montant, devise)`.
- `MonEspace.vue` : `GET /comptes` `{ taille: 50, tri: 'idCompte,asc' }` et `GET /transactions` `{ taille: 5, tri:
  'dateTransaction,desc' }`, chacun dans son cadre, avec son attente et son erreur.
  - Comptes : une carte par compte (type, numéro, solde, `Statut` s'il n'est pas actif), lien `/mes-comptes?compte={id}` ;
    « Total de vos comptes : … » quand `totalDesComptes` n'est pas `null` ; sans compte : « Vous n’avez encore aucun
    compte : adressez-vous à votre agence pour en ouvrir un. »
  - Opérations : date (`dateHeure`), libellé, numéro du compte, `montantSigne`, « Annulée » (`statutOperation`) ; lien
    « Voir mes comptes » (`/mes-comptes`) ; sans opération : « Aucune opération pour l’instant. »
  - Raccourci « Faire un virement » (`/virement`) quand un compte est actif.

- [ ] **Step 1: Write the failing tests:**
  - `espaceClient.spec.js` : `estActif : un statut absent compte actif` ; `totalDesComptes : comptes non fermés, même
    devise, à partir de deux` (Courant 150 000 + Épargne bloquée 25 000 → 175 000 XAF ; avec un seul compte non fermé →
    `null` ; devises XAF et EUR → `null`) ; `montantSigne` (`'+ 200 000 FCFA'`, `'− 50 000 FCFA'`, espaces comparés après
    `simple()`) ; `entierPositif` (`'12'` → 12 ; `'abc'`, `'0'`, `'-3'`, `'1.5'` → `null`).
  - `MonEspace.spec.js` : `salue le client et montre ses comptes avec leur total` (liens `/mes-comptes?compte=12`) ;
    `dernières opérations signées, avec « Annulée »` (paramètres exacts) ; `sans compte : le message de l'agence, sans
    raccourci` ; `un cadre en erreur n'empêche pas l'autre` (`GET /transactions` 500 → erreur dans son cadre, comptes
    affichés) ; `le raccourci de virement seulement avec un compte actif`.
- [ ] **Step 2: Run** `npx vitest run src/service/espaceClient.spec.js src/views/MonEspace.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 4: Mes comptes et relevé

**Files:** Modify `navigation.js`, `router/index.js`, `navigation.spec.js` ; Create `views/MesComptes.vue` ; Test
`views/MesComptes.spec.js`.

**Interfaces:**
- Consumes: `entierPositif`, `estActif` (Tâche 3) ; `components/comptes/Releve.vue` (prop `compte`) ; `Statut`,
  `statutCompte`.
- Produces: page `{ nom: 'mesComptes', chemin: '/mes-comptes', titre: 'Mes comptes', icone: 'pi pi-wallet', droits: [],
  section: 'monEspace', client: true, resume: 'Vos comptes, leur relevé et son impression.' }` après `espace` ; route
  `mesComptes`.
  - `GET /comptes` `{ taille: 50, tri: 'idCompte,asc' }` ; chaque compte (type, numéro, solde, ouverture, statut) mène à
    `{ query: { compte: id } }` ; le compte choisi est celui de `?compte=`, ou le seul compte.
  - Compte choisi : ses informations, puis `<Releve :compte="compte" />`. Bloqué : « Ce compte est bloqué : aucune
    opération n’est possible. Adressez-vous à votre agence. » ; fermé : « Ce compte est fermé ; son historique reste
    consultable. » ; actif : lien « Faire un virement depuis ce compte » (`/virement?compte={id}`).
  - `?compte=` absent de la liste : « Compte introuvable. », la liste, et aucun relevé demandé.

- [ ] **Step 1: Write the failing tests:** `liste ses comptes et montre le relevé du compte de l'adresse`
  (`/mes-comptes?compte=12` → `GET /comptes/12/releve`) ; `un seul compte : son relevé d'office` ; `compte bloqué : la
  note, sans virement` ; `compte fermé : la note` ; `compte actif : le lien vers le virement` (`/virement?compte=12`) ;
  `compte absent de sa liste : « Compte introuvable. », sans relevé demandé` ; navigation : la liste des pages du client
  gagne `['mesComptes', '/mes-comptes', 'Mes comptes', 'pi pi-wallet', 'monEspace']`.
- [ ] **Step 2: Run** `npx vitest run src/views/MesComptes.spec.js src/navigation.spec.js src/router/index.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 5: Virement

**Files:** Modify `navigation.js`, `router/index.js`, `navigation.spec.js`, `service/espaceClient.js` (+ spec) ;
Create `views/Virement.vue` ; Test `views/Virement.spec.js`.

**Interfaces:**
- Produces (`espaceClient.js`) :
  - `normaliserNumero(numero) → string` : espaces retirés, majuscules (`null` → `''`) ;
  - `controlerVirement({ compte, numero, montant }) → Record<string, string>`, toutes les erreurs à la fois :
    `idCompteSource` « Le compte à débiter est obligatoire. » ; `numeroCompteDestination` « Le numéro du compte
    destinataire est obligatoire. », ou, s'il égale le numéro normalisé du compte, « Le compte destinataire doit être
    différent du compte débité. » ; `montant` « Le montant du virement doit être supérieur à 0. », ou, au-dessus de
    `compte.solde`, `Le montant dépasse le solde de ce compte (${montant(compte.solde, compte.devise)}).`
- Page `{ nom: 'virement', chemin: '/virement', titre: 'Virement', icone: 'pi pi-arrow-right-arrow-left', droits: [],
  section: 'monEspace', client: true, resume: 'Un virement depuis l’un de vos comptes, confirmé par votre mot de passe.' }`
  après `mesComptes`.
- `Virement.vue`, trois temps (`etape` : `'saisie'`, `'confirmation'`, `'resultat'`) :
  - Saisie : `Select` `label-id="compte-virement"` (comptes `estActif` de `GET /comptes` `{ taille: 50, tri:
    'idCompte,asc' }`, avec leur solde ; celui de `?compte=` s'il est actif, ou le seul) ; `InputText`
    `id="numero-virement"`, et un bouton par autre compte actif, sous « Vers un de mes comptes », qui en remplit le
    numéro ; `InputNumber` `input-id="montant-virement"` ; « Continuer » → `controlerVirement`, puis la confirmation.
  - Confirmation : récapitulatif (du compte …, vers le compte …, montant) ; `Password`
    `input-id="mot-de-passe-virement"` ; « Pour votre sécurité, votre mot de passe vous est redemandé. Après 5 essais
    incorrects, les virements sont bloqués 15 minutes. » ; « Un virement confirmé ne peut pas être annulé depuis votre
    espace. » ; « Modifier » (retour, saisie gardée) ; « Confirmer le virement » (`:loading="occupe"`) →
    `POST /comptes/virements` `{ idCompteSource, numeroCompteDestination: normaliserNumero(numero), montant, motDePasse }`.
  - Réponses : réussite → résultat ; erreur sur `motDePasse` ou 429 → reste sur la confirmation ; erreur sur
    `idCompteSource`, `numeroCompteDestination` ou `montant` → saisie, l'erreur sous son champ ; tout autre refus →
    saisie, message, comptes relus (404 : « Ce compte est introuvable. ») ; réponse perdue (statut 0, 502, 504) → de
    même, avec « Vérifiez vos dernières opérations avant de recommencer : le virement a pu être enregistré. » Le mot de
    passe saisi est effacé après chaque envoi.
  - Résultat : « Virement effectué » ; « Opération n° {idTransaction} du {dateHeure(date)} » ; « {montant} du compte
    {numeroCompteSource} vers le compte {numeroCompteDestination} » ; « Nouveau solde de votre compte : {montant(
    soldeCompteSource, devise)} » ; liens « Voir le relevé de ce compte » (`/mes-comptes?compte={idCompteSource}`) et
    « Faire un autre virement » (saisie vide) ; les comptes se relisent, et leur échec n'efface pas le résultat.
  - Aucun compte actif : « Aucun de vos comptes ne peut faire de virement pour le moment. », sans formulaire.

- [ ] **Step 1: Write the failing tests:**
  - `espaceClient.spec.js` : `normaliserNumero` (`' cm 0000 000099 '` → `'CM0000000099'`) ; `controlerVirement : toutes
    les erreurs à la fois` (rien ; même compte écrit en minuscules avec espaces ; 0 ; 200 000 sur un solde de 150 000 →
    « … (150 000 FCFA). »).
  - `Virement.spec.js` : `ne propose que les comptes actifs, celui de l'adresse d'office` ; `contrôles du site, sans
    rien envoyer` ; `« Vers un de mes comptes » remplit le numéro` ; `confirmation puis virement : corps exact, résultat,
    comptes relus` (saisie `' cm 0000000099 '` → corps `{ idCompteSource: 12, numeroCompteDestination: 'CM0000000099',
    montant: 25000, motDePasse: 'secret-1' }` ; deux `GET /comptes`) ; `mot de passe faux : la confirmation reste,
    l'erreur sous le mot de passe, champ vidé` ; `numéro inconnu : retour à la saisie, l'erreur sous le numéro` (400
    `champs.numeroCompteDestination` « Aucun compte ne porte ce numéro. ») ; `trop d'essais : le message du serveur sur
    la confirmation` (429) ; `compte bloqué entre-temps : retour à la saisie, message, comptes relus` (400 sans champ) ;
    `réponse perdue : retour à la saisie, comptes relus, vérifier ses opérations` (504) ; `session expirée à la
    confirmation : un seul envoi` (401 : un seul `POST`, `estConnecte` faux, mot de passe vidé) ; `double clic : un seul
    virement` (réponse retenue jusqu'au second clic) ; `la relecture des comptes échoue : le résultat reste` ; `aucun
    compte actif : pas de formulaire`.
  - navigation : la liste des pages du client gagne `virement`.
- [ ] **Step 2: Run** `npx vitest run src/service/espaceClient.spec.js src/views/Virement.spec.js src/navigation.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 6: Mon compte du client

**Files:** Modify `components/MonCompte.vue` ; Test `components/MonCompte.spec.js`.

**Interfaces:**
- Consumes: `session.profil.client` (`ClientDTO`).
- Produces: pour `profil.type === 'CLIENT'`, les lignes « Nom » (`nomAffiche`), « Adresse e-mail », « Téléphone »,
  « Adresse » (`adresse` et `ville` joints par « , »), « Agence » (`nomAgence`), « Conseiller » (`nomConseiller`),
  « Client depuis le » (`date(dateInscription)`), « Revenus mensuels déclarés », « Charges mensuelles déclarées »
  (`montant`) ; puis « La banque s’en sert pour étudier vos demandes de prêt. Pour corriger ces informations,
  adressez-vous à votre agence. » Pour le personnel, rien ne change.

- [ ] **Step 1: Write the failing tests:** `client : sa fiche en lecture, et où la corriger` (connexion par
  `ESPACE_CLIENT`, `profilClient({ telephone, adresse, ville, nomAgence, nomConseiller, dateInscription: '2024-03-15',
  revenuMensuel: 350000, chargesMensuelles: 90000 })` ; « 15/03/2024 », « 350 000 FCFA » ; pas de « Nom d’utilisateur ») ;
  `client : change son mot de passe comme le personnel` (`POST /moi/mot-de-passe`, corps exact).
- [ ] **Step 2: Run** `npx vitest run src/components/MonCompte.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 7: Vérification de l'étape 1, parcours dans Edge, guide

**Files:** Create `<scratchpad>/outils/demarrer-essai-espace.ps1`, `<scratchpad>/captures/espace-client.mjs` (aides de
`credit2.mjs`) ; Modify `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md`.

- [ ] **Step 1:** toute la suite Vitest, eslint, prettier, `npx vite build`. Expected : tout vert, aucun avertissement
  nouveau.
- [ ] **Step 2:** jar (`tester-srv4.sh espace --jar` → BUILD SUCCESS) ; copie `verif_espace_client` ; backend sur 8090 ;
  Vite sur 5173. Choisir par SQL, sur la copie seulement, un client qui a deux comptes actifs dont un d'au moins 100 000
  FCFA, et le numéro d'un compte actif d'un autre client ; l'administrateur d'essai lui donne un nouveau mot de passe
  (`POST /api/clients/{id}/mot-de-passe`, tiré au hasard dans le script, jamais affiché).
- [ ] **Step 3:** parcours `espace-client.mjs` (partie 1), bureau 1366 px et téléphone 390 px, captures regardées une à
  une : connexion « Client » ; accueil (soldes, total, opérations) ; Mes comptes (relevé) ; virement refusé (mot de
  passe faux, numéro inconnu, montant au-dessus du solde), puis réussi vers l'autre client, nouveau solde, opération sur
  l'accueil ; Mon compte (fiche, changement du mot de passe), déconnexion, reconnexion avec le nouveau ; `/supervision`
  tapée par le client → son accueil ; `/mon-espace` tapée par l'administrateur → la supervision. Expected : aucun écart,
  aucune erreur dans la console du navigateur.
- [ ] **Step 4:** guide : partie 17 « Espace client » (étape 1) ; partie 12 : se connecter en client pour une
  démonstration (nouveau mot de passe donné par l'administrateur depuis Clients › fiche, ou mot de passe de
  démonstration des clients Mockaroo, propriété `app.demo.mot-de-passe-clients`, sans écrire sa valeur).
- [ ] **Step 5:** court compte rendu à l'utilisateur (ce qui marche, captures, écarts), puis l'étape 2 sans attendre,
  sauf avis contraire.

## Étape 2 : demandes de prêt, prêts, documents

### Task 8: Mes demandes de prêt : liste, catalogue, fiche, dépôt

**Files:** Modify `navigation.js`, `router/index.js`, `navigation.spec.js`, `components/credit/NouvelleDemande.vue` ;
Create `views/MesDemandes.vue`, `components/client/MaDemande.vue` ; Test `views/MesDemandes.spec.js` (et
`views/DemandesPret.spec.js`, inchangé, reste vert).

**Interfaces:**
- Produces:
  - `SECTIONS` gagne `{ code: 'monCredit', titre: 'Mon crédit' }` (la dernière) ; page `{ nom: 'mesDemandes', chemin:
    '/mes-demandes', titre: 'Mes demandes de prêt', icone: 'pi pi-inbox', droits: [], section: 'monCredit', client:
    true, resume: 'Vos demandes de prêt, nos produits, le dépôt et l’annulation.' }`.
  - `NouvelleDemande.vue` : props nouvelles `pourClient` (`Boolean`, `false`) et `idProduit` (`Number`, `null`, produit
    choisi à l'ouverture). En mode client : ni champ ni contrôle du client, corps sans `client` ; introduction « Votre
    demande est étudiée par la banque ; la date est celle du jour. » ; hors limites : « En dehors des limites de ce
    produit : la banque pourra refuser la demande. » ; aide de l'objet : « Facultatif : ce que vous voulez financer (255
    caractères au plus). » Mode du personnel inchangé.
  - `MesDemandes.vue` : `useListeServeur('/demandes-pret', { tri: 'idDemande,desc' })` (date, produit, montant
    souhaité, durée, statut) ; vide : « Vous n’avez encore déposé aucune demande. » ; « Nos prêts » depuis
    `GET /produits-pret` (nom, type, `taux`, `fourchette(montantMin, montantMax)`, `duree(dureeMinMois, dureeMaxMois)`,
    bouton « Demander ce prêt ») ; bouton « Nouvelle demande » ; `?nouvelle=1` ouvre le formulaire puis quitte l'adresse ;
    après `deposee` : `?demande={idDemande}` et liste relue ; fiche par `?demande=`.
  - `MaDemande.vue` : prop `idDemande`, émet `fermer` et `modifie` ; `GET /demandes-pret/{id}` seulement ; produit,
    montant, durée, objet, date, `Statut` ; en attente : « Votre demande est enregistrée : elle attend la décision de la
    banque. » ; refusée : « Motif du refus : … » ; annulée : « Motif de l’annulation : … » ; date de décision ; accordée
    avec `idPret` : « Voir le prêt » (`/mes-prets?pret={idPret}`) ; « Retour à mes demandes ».

- [ ] **Step 1: Write the failing tests:** `liste ses demandes, les plus récentes d'abord` (`tri` `idDemande,desc`, sans
  `idClient`) ; `catalogue : « Demander ce prêt » choisit ce produit dans le formulaire` ; `dépôt sans choix du client :
  corps sans client, la fiche de la demande s'ouvre` (corps `{ produitPret: { idProduit: 2 }, montantSouhaite: 1500000,
  dureeSouhaiteeMois: 24, motif: 'Achat d’un taxi' }` ; `?demande=61` ; liste relue) ; `hors des limites du produit : la
  remarque du client, sans blocage` ; `l'adresse ?nouvelle=1 ouvre le formulaire` ; `fiche : motif du refus, lien vers
  le prêt d'une demande accordée, jamais d'éligibilité` (aucun appel à `/eligibilite`) ; `sans demande : le message` ;
  navigation : section « Mon crédit » et page `mesDemandes`.
- [ ] **Step 2: Run** `npx vitest run src/views/MesDemandes.spec.js src/views/DemandesPret.spec.js src/navigation.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS (`DemandesPret.spec.js` sans changement).

### Task 9: Annuler sa demande

**Files:** Modify `components/credit/AnnulationDemande.vue`, `components/client/MaDemande.vue` ; Test
`views/MesDemandes.spec.js` (et `views/DemandesPret.spec.js`, inchangé).

**Interfaces:**
- Produces: `AnnulationDemande.vue` : prop nouvelle `pourClient` (`Boolean`, `false`). En mode client : motif
  facultatif (pas d'erreur locale, champ non obligatoire, aide « Facultatif : pourquoi vous retirez votre demande. ») ;
  corps `{ motif }` s'il est rempli, sinon `{}` ; introduction « Demande n° {id} : {montant} sur {durée} mois. » Dans
  `MaDemande.vue` : « Annuler la demande » pour une demande en attente (statut absent compris) ; `annulee` → fiche
  relue et `modifie` émis ; `perimee` → fiche relue.

- [ ] **Step 1: Write the failing tests:** `annule sans motif : corps vide, « Annulée par le client » sur la fiche
  relue` ; `annule avec un motif` ; `demande décidée entre-temps : le refus dans la fenêtre, la fiche relue` (400 « La
  demande n°61 est … ») ; `pas d'« Annuler la demande » sur une demande décidée`.
- [ ] **Step 2: Run** `npx vitest run src/views/MesDemandes.spec.js src/views/DemandesPret.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 10: Mes prêts

**Files:** Modify `navigation.js`, `router/index.js`, `navigation.spec.js`, `service/espaceClient.js` (+ spec) ;
Create `views/MesPrets.vue`, `components/client/MonPret.vue` ; Test `views/MesPrets.spec.js`.

**Interfaces:**
- Produces:
  - `resumePret(echeances, aujourdhui = new Date()) → { paye, resteDu, prochaine, enRetard }` : `paye` = somme de
    `montantPaye` (pour une échéance `PAYEE` sans `montantPaye`, son `montantDu`) ; `resteDu` = somme de
    `resteEcheance` ; `prochaine` = la plus ancienne non payée (par `dateEcheance`, puis `numeroEcheance`) sous la forme
    `{ dateEcheance, reste }`, ou `null` ; `enRetard` = nombre d'échéances `etatEcheance(e, aujourdhui) === 'EN_RETARD'`.
  - Page `{ nom: 'mesPrets', chemin: '/mes-prets', titre: 'Mes prêts', icone: 'pi pi-briefcase', droits: [], section:
    'monCredit', client: true, resume: 'Vos prêts, leur échéancier et ce qui reste à payer.' }` après `mesDemandes`.
  - `MesPrets.vue` : `useListeServeur('/prets', { tri: 'idPret,desc' })` (numéro, produit, montant accordé, taux, durée,
    date d'octroi, `statutPret`) ; vide : « Vous n’avez aucun prêt. » ; fiche par `?pret=`.
  - `MonPret.vue` : prop `idPret`, émet `fermer` ; `GET /prets/{id}` et `GET /echeances/pret/{id}` seulement ; « Déjà
    payé », « Reste dû », « Prochaine échéance » (date et reste, ou « — »), « Échéances en retard » (niveau critique
    au-dessus de zéro) ; « Compte crédité » : lien `/mes-comptes?compte={idCompteDeblocage}` ; `<Echeancier :pret
    :echeances />` sans encaissement ; « Les paiements sont enregistrés par la banque. » ; « Retour à mes prêts ».

- [ ] **Step 1: Write the failing tests:** `espaceClient.spec.js` : `resumePret` (au 10/12/2026, trois échéances de
  100 000 : n° 1 du 05/11/2026 `PAYEE` avec `montantPaye` 100 000 ; n° 2 du 05/12/2026 payée en partie, `montantPaye`
  40 000 ; n° 3 du 05/01/2027 sans paiement → `paye` 140 000, `resteDu` 160 000, `prochaine` `{ dateEcheance:
  '2026-12-05', reste: 60000 }`, `enRetard` 1 ; sans échéance → `{ paye: 0, resteDu: 0, prochaine: null, enRetard: 0 }`) ; `MesPrets.spec.js` : `liste ses prêts` ; `fiche :
  résumé, échéancier, compte crédité, jamais de garanties ni de relances` (aucun appel à `/garanties` ni `/relances`) ;
  `échéance en partie payée et passée : en retard, pour son reste` (horloge fixée au 10/12/2026) ; `sans prêt : le
  message` ; navigation : page `mesPrets`.
- [ ] **Step 2: Run** `npx vitest run src/service/espaceClient.spec.js src/views/MesPrets.spec.js src/navigation.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 11: Mes documents

**Files:** Modify `navigation.js`, `router/index.js`, `navigation.spec.js`, `service/espaceClient.js` ; Create
`views/MesDocuments.vue`, `components/client/DepotClient.vue`, `components/client/MonDocument.vue` ; Test
`views/MesDocuments.spec.js`.

**Interfaces:**
- Consumes: `verifierFichiers`, `DELAI_LECTURE`, `EXTENSIONS_ACCEPTEES` (`documents.js`) ; `statutDocument` ;
  `ApercuFichier` (props `idDocument`, `nomFichier`).
- Produces:
  - `espaceClient.js` : `TYPES_PIECES_CLIENT = ['Pièce d’identité', 'Justificatif de domicile', 'Bulletin de salaire',
    'Relevé bancaire', 'Avis d’imposition', 'Titre de propriété']`.
  - Page `{ nom: 'mesDocuments', chemin: '/mes-documents', titre: 'Mes documents', icone: 'pi pi-file', droits: [],
    section: 'monEspace', client: true, resume: 'Vos pièces : dépôt, suivi de la vérification et aperçu.' }` entre
    `virement` et `mesDemandes`.
  - `MesDocuments.vue` : `GET /documents` sans paramètre, dans l'ordre du serveur, les plus récents d'abord (type,
    fichier, déposé le, « Prêt n° … », statut) ; rejeté :
    « Motif du rejet : … » ; `ECHEC_LECTURE` : « Le document n’a pas pu être lu : déposez une image plus nette. » ; vide :
    « Vous n’avez encore déposé aucun document. » ; « Déposer un document » ; `?deposer=1` ouvre le dépôt puis quitte
    l'adresse ; après `depose` : message « Document reçu : la banque va le vérifier. » et liste relue ; fiche par
    `?document=`.
  - `DepotClient.vue` : `v-model:visible`, émet `depose` ; un fichier (`id="fichier-depot-client"`, types de
    `EXTENSIONS_ACCEPTEES`) ; type (`id="type-depot-client"`, suggestions `TYPES_PIECES_CLIENT`) ; prêt facultatif
    (`label-id="pret-depot-client"`, ses prêts de `GET /prets` `{ taille: 50, tri: 'idPret,desc' }`). Erreurs locales :
    `file` « Choisissez un fichier. » ou le message de `verifierFichiers([fichier])` ; `typeDocument` « Le type de
    document est obligatoire. » Envoi : form-data `file`, `typeDocument`, `idPret` s'il est choisi, sur
    `POST /documents/upload` avec `{ timeout: DELAI_LECTURE }` ; attente : « Envoi et lecture du document… Cela peut
    prendre une à deux minutes. » ; la lecture de la réponse n'est pas affichée.
  - `MonDocument.vue` : prop `idDocument`, émet `fermer` ; `GET /documents/{id}` ; type, fichier, déposé le, prêt,
    statut, vérifié le, motif du rejet ; `<ApercuFichier>` ; « Retour à mes documents ».

- [ ] **Step 1: Write the failing tests:** `liste ses documents, le motif d'un rejet, le conseil pour un illisible` ;
  `dépôt d'un seul fichier : form-data, délai de lecture, liste relue` (`file` nommé `carte.png`, `typeDocument`
  « Pièce d’identité », `idPret` `'3'` ; `delai` 300 000 ; un second envoi pendant l'attente ne part pas) ; `fichier et
  type obligatoires, extension refusée, rien n'est envoyé` ; `erreur du serveur sous le fichier` (400 `champs.file`) ;
  `fiche : statut, motif, aperçu du fichier` (`GET /documents/42/fichier`) ; `l'adresse ?deposer=1 ouvre le dépôt` ;
  navigation : page `mesDocuments` dans « Mon espace ».
- [ ] **Step 2: Run** `npx vitest run src/views/MesDocuments.spec.js src/navigation.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 12: Compléments de l'accueil

**Files:** Create `components/client/ResumeCredit.vue`, `components/client/ResumeDocuments.vue` ; Modify
`views/MonEspace.vue` ; Test `views/MonEspace.spec.js`.

**Interfaces:**
- Consumes: `resumePret` (Tâche 10) ; `total(reponse)` (`http.js`).
- Produces:
  - `ResumeCredit.vue` : `GET /demandes-pret` `{ statut: 'EN_ATTENTE', taille: 1 }` → « Demandes en attente : {total} »
    (lien `/mes-demandes`) ; `GET /prets` `{ taille: 50, tri: 'idPret,asc' }`, prêts non `REMBOURSE` (statut absent =
    en cours), pour chacun `GET /echeances/pret/{id}` → « Prêt {numeroPret} : prochaine échéance le {date}, {reste} »,
    et « {n} échéance(s) en retard » en niveau critique quand il y en a ; aucun : « Aucun prêt en cours. » ; son erreur
    dans son cadre.
  - `ResumeDocuments.vue` : `GET /documents` → « En attente de vérification : {n} » (ni `VALIDE` ni `REJETE`) et
    « Rejetés : {n} » (lien `/mes-documents`) ; son erreur dans son cadre.
  - `MonEspace.vue` : ces deux cadres, et les raccourcis « Demander un prêt » (`/mes-demandes?nouvelle=1`) et « Déposer
    un document » (`/mes-documents?deposer=1`).

- [ ] **Step 1: Write the failing tests:** `mon crédit : demandes en attente, prochaine échéance et retards de chaque
  prêt en cours` (échéance en partie payée et passée : son reste, et « 1 échéance(s) en retard ») ; `un prêt remboursé
  n'apparaît pas ; sans prêt : le message` ; `mes documents : en attente et rejetés` ; `les cadres du crédit et des
  documents en erreur n'empêchent pas les comptes` ; `raccourcis : demander un prêt et déposer un document`.
- [ ] **Step 2: Run** `npx vitest run src/views/MonEspace.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 13: Vérification complète, parcours de l'étape 2, guide, mémoire

**Files:** Modify `<scratchpad>/captures/espace-client.mjs` (partie 2), `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md`,
mémoire `frontend-decisions.md`.

- [ ] **Step 1:** toute la suite Vitest, eslint, prettier, `npx vite build`. Expected : tout vert, aucun avertissement
  nouveau.
- [ ] **Step 2:** sur la même copie, comptes d'essai des Engagements et du Secrétariat créés par l'administrateur
  d'essai, comme dans `credit2.mjs`. Parcours (partie 2), bureau et téléphone, captures regardées une à une :
  - le client demande un prêt depuis « Nos prêts », voit la fiche en attente, l'annule sans motif (« Annulée par le
    client ») ;
  - il en dépose une seconde ; les Engagements l'accordent sur son compte ; le client voit le prêt, son résumé, son
    échéancier, le compte crédité et son relevé, et la prochaine échéance sur l'accueil ;
  - il dépose une image de pièce, le Secrétariat la rejette avec un motif, et le client voit ce motif ;
  - les adresses croisées entre espaces restent refusées.
  Expected : aucun écart, aucune erreur dans la console du navigateur.
- [ ] **Step 3:** guide (partie 17 complète) et mémoire `frontend-decisions.md` (espace client fait et vérifié, à
  commiter par l'utilisateur).
- [ ] **Step 4:** revue finale de tout le travail, corrections, puis compte rendu à l'utilisateur (décisions prises en
  cours de route, petits points laissés de côté), sans commit.
