# Modèles de fraude : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ajouter au site du personnel la page Modèles de fraude, réservée à l'administrateur : état du service
d'apprentissage, réglages en lecture, registre et fiche des modèles, entraînement, activation à quatre yeux, retrait ou
rejet, surveillance de la dérive, en direct, sans changer le serveur.

**Architecture:** les règles de la page sont des fonctions pures et testées (`service/modeles.js` : bornes, corps de
l'entraînement, raison d'un « Activer » grisé, mesures en français, filtres, tuiles) ; la page suit Documents (registre
derrière, fiche par l'adresse `?modele=`) ; trois fenêtres (entraîner, activer, retirer ou rejeter) et un cadre de
surveillance sont des composants de `components/modeles/` ; le direct passe par `useDirect`.

**Tech Stack:** Vue 3.5, PrimeVue 4.5, Tailwind 4, Vitest 2.1 + @vue/test-utils (`fauxServeur`) ; serveur Spring Boot
4.1.2 et service Python (FastAPI, Python 3.14.6, `.venv`) inchangés ; parcours dans Edge par playwright-core.

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-08-modeles-fraude-design.md`

## Global Constraints

- Le serveur ne change pas : aucun fichier de `src/main` ni de `fraude-ml` modifié.
- Droits : page `GERER_MODELES` (administrateur seul) ; tuile et direct de la liaison `CONSULTER_FRAUDE` ; noms des auteurs `GERER_UTILISATEURS`, à défaut « compte n° X ».
- Entraînement : délai d'attente du navigateur 320 000 ms (le serveur Java abandonne à 300 s).
- Bornes : `joursHistorique` entier de 30 à 3650 ; `maturiteJours` entier de 0 à 365, pour `SUPERVISE` seulement ; commentaire d'activation 1000 caractères au plus, facultatif ; motif de retrait ou de rejet 3 à 1000 caractères, espaces du bord retirés ; surveillance sur 7, 30 ou 90 jours (30 au départ).
- Un champ vide de l'entraînement n'est pas envoyé (le service prend alors son réglage) ; `maturiteJours` à 0 est une valeur, envoyée.
- Qui entraîne, active ou retire n'est jamais envoyé : le serveur le lit dans le jeton.
- Textes au « vous », en français ; un état = icône + libellé (`Statut.vue`, `libelles.js`) ; dates et nombres par `service/format.js`.
- Mobile : toute grille commence par `grid-cols-1`.
- Essais sur une copie jetable ; jamais d'entraînement sur sce_db ; comptes d'essai dans la copie seulement ; la page d'accueil de l'administrateur reste la Supervision.
- Secrets : ni `secrets.properties`, ni `fraude-ml/config_locale.bat`, ni les lignes masquées des scripts d'essai ne s'affichent ; le service Python de la copie se lance sans `config_locale.bat`, avec une clé d'essai.
- Pas de commit : l'utilisateur commite lui-même. `src/assets` (sous-module) n'est jamais modifié.

## Review Focus

- Entraînement de plus de 30 secondes : la requête part avec `delai` 320 000 ; la fenêtre ne se ferme pas et dit « Entraînement en cours… ». Test : Tâche 5.
- Service arrêté pendant que la page est ouverte (503 sur `/sante`, `/modeles`) : le message du serveur, « Réessayer », les réglages du serveur toujours lisibles, les boutons d'action grisés. Test : Tâche 3.
- Modèle activé par l'autre administrateur pendant que sa fiche est ouverte : l'évènement `ACTIVATION` relit la fiche et le registre ; « Activer » disparaît, « Retirer » apparaît. Test : Tâche 4.
- Mesures incomplètes : seuil élevé `null` (« aucun »), mesure `null` (« — »), mesure inconnue (son nom), aucune fraude confirmée connue. Test : Tâche 4.
- Saisies limites : motif « ab » ou fait d'espaces, 1001 caractères ; 29, 3651 ou 365,5 jours ; santé illisible (quatre yeux inconnus) et modèle entraîné par soi : « Activer » grisé. Tests : Tâches 2 et 5.

## Fichiers

Site (`c:\Users\Admin\Desktop\demo\frontend-bancaire\src`) :
- Créer `service/modeles.js`, `views/ModelesFraude.vue`, `components/modeles/FicheModele.vue`,
  `components/modeles/EntrainementModele.vue`, `components/modeles/ActivationModele.vue`,
  `components/modeles/RetraitModele.vue`, `components/modeles/SurveillanceModeles.vue`.
- Modifier `service/libelles.js`, `service/erreurs.js`, `navigation.js`, `router/index.js`.
- Tests : créer `service/modeles.spec.js`, `views/ModelesFraude.spec.js` ; modifier `service/libelles.spec.js`,
  `service/erreurs.spec.js`, `navigation.spec.js`, `router/index.spec.js`.

Essais et documentation : `<scratchpad>/outils/demarrer-essai-modeles.ps1`, `<scratchpad>/essai-modeles/reponses/`,
`<scratchpad>/captures/modeles.mjs` ; `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` ; mémoire `frontend-decisions.md`.

## Commandes

- Site (dans `frontend-bancaire`) : `npx vitest run <fichiers> --maxWorkers=2 --minWorkers=1` ; toute la suite :
  `npx vitest run --maxWorkers=2 --minWorkers=1` ; `npx eslint . --ext .vue,.js,.jsx,.cjs,.mjs --ignore-path .gitignore`
  (jamais le script `lint`, qui corrige) ; `npx prettier --check src` (seuls les 4 fichiers de `src/assets` sortent) ;
  `npx vite build`.
- Jar des essais : `bash <scratchpad>/outils/tester-srv4.sh modeles --jar`.
- Copie jetable : instance `<scratchpad>/pg-quatre-pages` (port 55433, démarrée hors bac à sable), base `verif_modeles`
  restaurée depuis `<scratchpad>/sce_db-avant-journal-et-ml.dump`.
- Service Python de la copie (dans `fraude-ml`) : `.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1
  --port 8011`, avec `DB_URL=postgresql://localhost:55433/verif_modeles`, `DB_USER=postgres`, `DB_PASSWORD` vide (accès
  `trust`), `FRAUDE_ML_CLE=essai-modeles-cle`.

---

### Task 1: La copie, le service sur la copie, et les vraies réponses

**Files:** Create `<scratchpad>/outils/demarrer-essai-modeles.ps1` (copie de `demarrer-essai-documents.ps1` faite par un
petit script Python qui ne l'affiche pas : base `verif_modeles`, plus `--app.fraude.ml.url=http://127.0.0.1:8011` et
`--app.fraude.ml.cle=essai-modeles-cle` ; il lance aussi le service Python ci-dessus et attend `GET /sante`),
`<scratchpad>/essai-modeles/reponses/*.json`.

**Interfaces:**
- Produces: comptes de la copie : `essai.admin` et `essai.admin2` (`ROLE_ADMIN`, SQL avec pgcrypto, copie seulement),
  `essai.finances` (API) ; réponses réelles enregistrées : `configuration.json`, `sante.json`, `modele-anomalie.json`
  (fiche détaillée), `refus-supervise.json` (422), `refus-quatre-yeux.json` (409), `surveillance.json`. Les fixtures des
  tâches suivantes en reprennent les noms de champs.

- [ ] **Step 1:** démarrer `pg-quatre-pages`, créer et restaurer `verif_modeles`, construire le jar, lancer
  `demarrer-essai-modeles.ps1`. Expected : jar « prêt en N s » ; `GET http://127.0.0.1:8011/sante` → `statut` « OK »,
  `base` « OK » ; tables `modeles_fraude`, `journal_modeles_fraude`, `scores_fraude_ml` créées dans la copie.
- [ ] **Step 2:** créer les comptes ; compter dans la copie les opérations des 365 derniers jours et les alertes
  « Confirmée ». Puis, en `essai.admin` : `GET /api/fraude/ml/configuration`, `/sante`, `/modeles` ;
  `POST /entrainer {"typeModele":"ANOMALIE"}` ; `POST /entrainer {"typeModele":"SUPERVISE"}` ;
  `POST /modeles/{id}/activer {}` sur le candidat ; `GET /surveillance?jours=30`. Enregistrer chaque réponse.
  Expected : 201 avec une fiche (`idModele`, `metriques`, `caracteristiques`, `journal`) ; 422 en français (« Il faut
  au moins 30 alertes classées « Confirmée » … ») ; 409 « Activation refusée » avec le problème des quatre yeux ;
  surveillance sans modèle actif → `modeles: []`.
- [ ] **Step 3:** comparer les réponses à la spec ; tout écart de nom ou de forme fait l'objet d'une décision notée au
  registre avant la Tâche 2. Si le détecteur est refusé faute de 200 opérations, le noter : le parcours en passera au
  guichet de la copie (API, `essai.finances`) avant d'entraîner.
- [ ] **Step 4:** arrêter le jar et le service Python ; garder l'instance pour la Tâche 7.

### Task 2: Règles de la page, libellés, erreurs, menu et route

**Files:** Create `service/modeles.js`, `views/ModelesFraude.vue` (titre seul, remplie en Tâche 3) ; Modify
`service/libelles.js`, `service/erreurs.js`, `navigation.js`, `router/index.js` ; Test `service/modeles.spec.js`,
`service/libelles.spec.js`, `service/erreurs.spec.js`, `navigation.spec.js`, `router/index.spec.js`.

**Interfaces:**
- Produces (`service/modeles.js`) :
  - `DELAI_ENTRAINEMENT = 320_000` ; `PERIODES_SURVEILLANCE = [7, 30, 90]`.
  - `verifierEntrainement({ typeModele, joursHistorique, maturiteJours }) → { [champ]: message }` (`{}` si tout va
    bien) : type absent → `typeModele` « Choisissez le type de modèle. » ; jours remplis mais pas entier de 30 à 3650 →
    `joursHistorique` « Entre 30 et 3650 jours, en nombre entier. » ; pour `SUPERVISE`, maturité remplie mais pas entier
    de 0 à 365 → `maturiteJours` « Entre 0 et 365 jours, en nombre entier. » (ignorée pour `ANOMALIE`).
  - `corpsEntrainement(saisie) → { typeModele, joursHistorique?, maturiteJours? }` (champ `null` ou vide absent ;
    `maturiteJours` seulement pour `SUPERVISE`).
  - `verifierMotif(texte) → string` (`''` si bon) : moins de 3 caractères après retrait des espaces du bord → « Le motif
    est obligatoire : 3 caractères au moins. » ; plus de 1000 → « Le motif fait 1000 caractères au plus. »
  - `raisonSansActivation(modele, { quatreYeux, idUtilisateur }) → string` (`''` si permise), dans cet ordre : statut
    ni `CANDIDAT` ni `RETIRE` → « Seul un candidat ou un modèle retiré peut être activé. » ; `metriques.bloquant` non
    vide → « Activation impossible : voyez ce qui la bloque dans la fiche. » ; `quatreYeux !== false` et
    `entrainePar === idUtilisateur` → « Un autre administrateur doit l'activer : vous avez entraîné ce modèle. »
  - `mesuresDuModele(modele) → [{ cle, libelle, valeur }]`, valeurs déjà mises en forme (`pourcent`, `nombre`,
    `decimal`), `null` → « — » :
    - `ANOMALIE` : `nbOperations` « Opérations apprises » ; `tauxAlerteAttendu` « Part signalée au niveau moyen » ;
      `tauxAlerteEleveAttendu` « Part signalée au niveau élevé » ; `tauxAlerteControle` « Part signalée sur la période
      de contrôle » ; `nbControle` « Opérations de la période de contrôle » ; `fraudesConnues` « Fraudes confirmées
      retrouvées » (« 3 sur 4 » avec `fraudesConnuesDetectees`, « aucune fraude confirmée connue » pour 0) ;
    - `SUPERVISE` : `methodeValidation` « Méthode de validation » (texte) ; `nbValidation` « Exemples de validation » ;
      `nbFraudesValidation` « Fraudes de validation » ; `prAuc` « Précision moyenne (PR-AUC) » (« 0,81 (hasard :
      0,05) » avec `tauxPositifs`) ; `rocAuc` « Aire sous la courbe ROC » ; `rappelSeuilMoyen` « Fraudes retrouvées au
      seuil moyen » ; `precisionSeuilMoyen` « Alertes justes au seuil moyen » ; `rappelSeuilEleve`,
      `precisionSeuilEleve` (même chose au seuil élevé) ; `tauxAlerteNormales` « Opérations normales signalées » ;
      `maturiteJours` « Maturité » (« 30 jours ») ;
    - une clé inconnue vient en dernier, sous son nom ; jamais `avertissements`, `bloquant`,
      `matriceConfusionSeuilMoyen`, `tauxPositifs`, `seuilMoyen`, `seuilEleve`, `fraudesConnuesDetectees`.
  - `casDeConfusion(modele) → [{ libelle, valeur }] | null` : « Fraudes signalées » (`vraisPositifs`), « Fausses
    alertes » (`fauxPositifs`), « Fraudes manquées » (`fauxNegatifs`), « Opérations normales laissées »
    (`vraisNegatifs`) ; `null` sans matrice.
  - `filtrerModeles(modeles, { type = 'TOUS', statut = 'TOUS' }) → modele[]` (numéro décroissant) ;
    `actifDuType(modeles, type) → modele | null` ; `nomAuteur(id, utilisateurs) → string` (`nomUtilisateur` du compte,
    sinon « compte n° 9 », « — » pour `null`).
  - `etatService(sante, erreur) → { valeur, niveau, detail }` : base `OK` → « En service », bon, « 2 connexion(s) en
    direct » ; base `INJOIGNABLE` → « Base injoignable », serieux ; erreur → « Injoignable », critique, son message.
  - `emploiModeles(configuration) → { valeur, detail }` : `active` faux → « Règles seules » ; `OBSERVATION` →
    « Observation » (« Le modèle note les opérations ; seules les règles décident. ») ; `DECISION` → « Décision » (« La
    note retenue est la plus haute des deux : le modèle peut déclencher une alerte à lui seul. »).
  - `niveauDerive(indice) → 'bon' | 'attention' | 'critique' | 'neutre'` (< 0,10 ; < 0,25 ; au-delà ; `null`).
- Produces (`libelles.js`) : `statutModele(code)` (`CANDIDAT` « Candidat » attention, `ACTIF` « Actif » bon, `RETIRE`
  « Retiré » neutre, `REJETE` « Rejeté » neutre, autre tel quel) ; `STATUTS_MODELE_PROPOSES` et
  `TYPES_MODELE_PROPOSES` (`{ valeur, libelle }`, d'abord `TOUS` « Tous ») ; `algorithmeModele(nom)`
  (`IsolationForest` « Forêt d'isolement », `HistGradientBoostingClassifier` « Gradient boosting », autre tel quel) ;
  `actionJournalModele(code)` (`ENTRAINEMENT` « Entraînement », `ACTIVATION` « Activation », `REMPLACEMENT`
  « Remplacement », `RETRAIT` « Retrait », `REJET` « Rejet »).
- Produces (`erreurs.js`) : `new ErreurApi(statut, message, champs = {}, problemes = [])` ; `versErreurApi` garde
  `corps.problemes` quand c'est un tableau.
- Produces : page `{ nom: 'modeles', chemin: '/modeles-fraude', titre: 'Modèles de fraude', icone:
  'pi pi-microchip-ai', droits: ['GERER_MODELES'], section: 'tableaux', resume: 'Apprentissage de la fraude :
  entraînement, activation à quatre yeux, retrait et surveillance.' }`, juste après `supervision` ; `VUES.modeles`.
  Adresse de la fiche : `/modeles-fraude?modele=<id>`.

- [ ] **Step 1: Write the failing tests:**
  - entraînement : `{ typeModele: 'ANOMALIE' }` → `{}` ; 29, 3651 et 365,5 jours refusés ; maturité 366 refusée pour
    `SUPERVISE`, ignorée pour `ANOMALIE` ; type absent refusé ; `corpsEntrainement` d'un détecteur aux champs vides →
    `{ typeModele: 'ANOMALIE' }` ; d'un supervisé à 730 jours et maturité 0 → `{ typeModele: 'SUPERVISE',
    joursHistorique: 730, maturiteJours: 0 }` ; d'un détecteur avec maturité 10 → sans `maturiteJours`.
  - motif : « ab », «    » et 1001 caractères refusés ; « abc » accepté.
  - activation : candidat entraîné par 3, utilisateur 3 : grisé avec `quatreYeux` vrai et avec `undefined`, permis
    avec `false` ; utilisateur 4 → `''` ; bloquant non vide → raison du bloquant ; `ACTIF` → raison du statut.
  - mesures : fiche d'un détecteur (libellés dans l'ordre, « 3 sur 4 », « aucune fraude confirmée connue ») ; d'un
    supervisé (PR-AUC avec le hasard, « 30 jours », `null` → « — », clé `nouvelleMesure` en dernier) ; `casDeConfusion`.
  - registre : `filtrerModeles` (ordre, type, statut) ; `actifDuType` ; `nomAuteur` ; `etatService` (trois cas) ;
    `emploiModeles` (trois cas) ; `niveauDerive` (0,05 ; 0,12 ; 0,30 ; `null`).
  - libellés : les quatre statuts, un code inconnu, les deux algorithmes, les cinq actions.
  - erreurs : 409 `{ erreur: 'Activation refusée', problemes: ['Principe des quatre yeux …'] }` → `problemes` gardés ;
    sans `problemes` → `[]`.
  - navigation : 11 pages ; `modeles` après `supervision` dans « Tableaux de bord » ; avec les vrais droits,
    l'administrateur a `['supervision', 'modeles', 'sce', …]`, les autres rôles sans changement.
  - routeur : `/modeles-fraude` ouvert à l'administrateur, refusé au Secrétariat (retour à `fraude`) ; l'administrateur
    arrive toujours sur `supervision`.
- [ ] **Step 2: Run** `npx vitest run src/service/modeles.spec.js src/service/libelles.spec.js src/service/erreurs.spec.js src/navigation.spec.js src/router --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 3: Page : tuiles, réglages, registre, direct, service arrêté

**Files:** Modify `views/ModelesFraude.vue` ; Test `views/ModelesFraude.spec.js` (même socle que `Documents.spec.js`,
direct remplacé comme dans `Supervision.spec.js`).

**Interfaces:**
- Consumes: `GET /fraude/ml/configuration`, `GET /fraude/ml/sante`, `GET /fraude/ml/modeles`, `GET /fraude/connexion-ml`
  (avec `CONSULTER_FRAUDE`), `GET /utilisateurs` (avec `GERER_UTILISATEURS`), lus en parallèle, chacun avec sa propre
  erreur ; `useDirect({ '/topic/fraude/modeles': …, '/topic/fraude/connexion-ml': … }, { surReprise: recharger })` ;
  `resumeLiaison` ; les fonctions de la Tâche 2.
- Produces: `ModelesFraude.vue` : `recharger()` ; `contexte` calculé `{ quatreYeux, idUtilisateur: session.profil.id,
  mode, joignable, modeles }` passé aux composants des Tâches 4 à 6 ; `version` (nombre augmenté à chaque évènement
  du direct) passé à la fiche et à la surveillance ; `?modele=` ouvre `FicheModele` (Tâche 4) ; le bouton « Entraîner
  un modèle » ouvre `EntrainementModele` (Tâche 5) ; `SurveillanceModeles` (Tâche 6) sous le registre.

- [ ] **Step 1: Write the failing tests:**
  - `tuiles : service, liaison, modèles actifs, emploi, candidats` (« En service », « Modèle n° 7 », « actif depuis le
    02/12/2026 », « Aucun » pour le supervisé, « Observation », « 1 » à approuver).
  - `réglages en lecture, avec ceux du service` (employé « Oui », mode, adresse, niveaux 30 et 60, quatre yeux « Oui »,
    clé exigée « Oui », versions, phrase sur `application.properties`).
  - `registre : le plus récent d'abord, filtres par type et statut sans nouvel appel` (colonnes ; « Activation
    bloquée » ; « 2 avertissements »).
  - `auteurs : nom du compte, ou « compte n° 9 »` (aussi quand `GET /utilisateurs` échoue).
  - `service arrêté : message du serveur, Réessayer, réglages du serveur, boutons grisés` (503 sur `/sante` et
    `/modeles` ; réglages du service « non lus » ; « Entraîner un modèle » grisé ; « Réessayer » relit tout).
  - `direct : un évènement met à jour les tuiles et relit le registre` (`ACTIVATION` avec `modelesActifs`) ;
    `entraînement lancé ailleurs : annoncé` (`ENTRAINEMENT_DEMARRE`) ; `reprise après coupure : tout est relu`.
- [ ] **Step 2: Run** `npx vitest run src/views/ModelesFraude.spec.js --maxWorkers=2 --minWorkers=1` → FAIL.
- [ ] **Step 3: Implement** (tuiles en grille, réglages en liste de définitions, registre en tableau sur grand écran et
  en cartes sur téléphone). **Step 4: Run** → PASS.

### Task 4: Fiche d'un modèle

**Files:** Create `components/modeles/FicheModele.vue` ; Modify `views/ModelesFraude.vue` ; Test
`views/ModelesFraude.spec.js`.

**Interfaces:**
- Consumes: `GET /fraude/ml/modeles/{id}` ; `mesuresDuModele`, `casDeConfusion`, `raisonSansActivation`, `nomAuteur`,
  `statutModele`, `algorithmeModele`, `actionJournalModele`, `typeModele`.
- Produces: `FicheModele.vue` : props `idModele` (Number), `contexte` (Object, Tâche 3), `utilisateurs` (Array),
  `version` (Number : la fiche se relit quand il change) ; émet `fermer` et `modifie`. Boutons selon le statut :
  « Activer » (candidat ou retiré ; grisé avec la raison, reliée par `aria-describedby`), « Retirer » (actif),
  « Rejeter » (candidat) ; tous grisés service arrêté. Les fenêtres derrière ces boutons viennent en Tâche 5.

- [ ] **Step 1: Write the failing tests:**
  - `fiche d'un détecteur : en-tête, mesures, caractéristiques, journal` (« Forêt d'isolement », période, exemples,
    seuils, « Entraîné le … par essai.admin », journal « Entraînement »).
  - `fiche d'un supervisé : PR-AUC et hasard, quatre cas, seuil élevé « aucun »`.
  - `ce qui bloque et les avertissements, tels quels`.
  - `mesure absente « — », mesure inconnue avec son nom`.
  - `boutons selon le statut : actif, candidat, retiré, rejeté`.
  - `quatre yeux : Activer grisé avec sa raison pour qui l'a entraîné`.
  - `activé ailleurs pendant la lecture : la fiche se relit` (évènement `ACTIVATION` du direct → nouveau
    `GET /fraude/ml/modeles/12` ; « Retirer » à la place d'« Activer »).
  - `modèle inconnu : le message et le retour à la liste` (404).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (en-tête, puis cadres « Ce qui bloque l'activation »,
  « Avertissements », « Mesures », « Caractéristiques », « Journal », activation et retrait, versions et empreinte
  repliées). **Step 4: Run** → PASS.

### Task 5: Entraîner, activer, retirer ou rejeter

**Files:** Create `components/modeles/EntrainementModele.vue`, `components/modeles/ActivationModele.vue`,
`components/modeles/RetraitModele.vue` ; Modify `components/modeles/FicheModele.vue`, `views/ModelesFraude.vue` ; Test
`views/ModelesFraude.spec.js`.

**Interfaces:**
- Consumes: `POST /fraude/ml/entrainer` (`timeout: DELAI_ENTRAINEMENT`, réponse : la fiche du candidat) ;
  `POST /fraude/ml/modeles/{id}/activer` (`{ commentaire }` seulement s'il est rempli, sinon `{}`) ;
  `POST /fraude/ml/modeles/{id}/retirer` `{ motif }` ; `verifierEntrainement`, `corpsEntrainement`, `verifierMotif`,
  `actifDuType` ; `ErreurApi.problemes`.
- Produces: `EntrainementModele.vue` : `v-model:visible` ; émet `entraine` (la fiche reçue) ; la page ouvre alors
  `?modele=<idModele>` et relit le registre. `ActivationModele.vue` : `v-model:visible`, props `modele`, `actif`
  (modèle actif du même type, ou `null`), `mode` ; émet `active`. `RetraitModele.vue` : `v-model:visible`, prop
  `modele` (titre « Retirer le modèle » pour un actif, « Rejeter le modèle » pour un candidat) ; émet `retire`.

- [ ] **Step 1: Write the failing tests:**
  - `entraîne un détecteur : champs vides non envoyés, délai de 320 secondes, la fiche du candidat s'ouvre` (corps
    `{ typeModele: 'ANOMALIE' }`, `delai` 320 000, adresse `?modele=12`, registre relu).
  - `entraîne un supervisé sur 730 jours, maturité 0` (corps exact).
  - `bornes : 29 jours refusés sans rien envoyer`.
  - `données insuffisantes : le message du service dans la fenêtre` (422).
  - `pendant l'entraînement, la fenêtre ne se ferme pas` (« Entraînement en cours… », fermeture impossible).
  - `active avec un commentaire, annonce le remplacement et le mode` (« Le modèle n° 4, actif depuis le … , sera
    remplacé » ; « En observation » ; `{ commentaire }`, et `{}` sans commentaire).
  - `refus 409 : le message et ses problèmes`.
  - `santé illisible : Activer grisé pour son auteur`.
  - `retire avec un motif obligatoire ; rejette un candidat` (« ab » → erreur, aucun envoi ; `maxlength` 1000 ; puis
    `{ motif }` ; fiche et registre relus).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (fenêtres `Dialog` comme `FicheDemande` ; nombres en `InputNumber`
  sans séparateur de milliers). **Step 4: Run** → PASS.

### Task 6: Surveillance

**Files:** Create `components/modeles/SurveillanceModeles.vue` ; Modify `views/ModelesFraude.vue` ; Test
`views/ModelesFraude.spec.js`.

**Interfaces:**
- Consumes: `GET /fraude/ml/surveillance` (`params: { jours }`) ; `niveauDerive`, `typeModele`, `pourcent`, `nombre`.
- Produces: `SurveillanceModeles.vue` : props `joignable` (Boolean), `version` (Number : relecture à chaque évènement
  du direct) ; période `PERIODES_SURVEILLANCE`, 30 au départ.

- [ ] **Step 1: Write the failing tests:**
  - `30 jours au départ, puis 7 : nouvel appel` (`params: { jours: 7 }`).
  - `indice de stabilité et sa lecture` (« Stable » bon, « Dérive modérée : à surveiller » attention, « Dérive
    importante : réentraîner le modèle » critique).
  - `moins de 50 opérations notées : la phrase du service`.
  - `aucun modèle actif : « Aucun modèle actif : rien à surveiller. »`.
  - `en production : fraudes confirmées, fausses alertes, part d'alertes justes` (`precisionObservee` `null` → « — »).
  - `service arrêté : le message et Réessayer`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.

### Task 7: Vérification complète, parcours dans Edge, guide

**Files:** Create `<scratchpad>/captures/modeles.mjs` ; Modify `c:\Users\Admin\Desktop\demo\GUIDE_FRONTEND.md` (partie
12 : la page et ses fichiers ; nouvelle partie « 16. Modèles de fraude ») ; mémoire `frontend-decisions.md`.

- [ ] **Step 1:** toute la suite Vitest, eslint, prettier, `npx vite build`. Expected : tout vert, aucun avertissement
  nouveau ; `find ../src/main ../fraude-ml/app -newer docs/superpowers/specs/2026-12-08-modeles-fraude-design.md` vide.
- [ ] **Step 2:** restaurer de nouveau `verif_modeles` (registre vide), relancer jar et service, puis le parcours
  `modeles.mjs` (Vite sur 5173), bureau 1366 px et téléphone 390 px, captures regardées une à une :
  - `essai.admin` entraîne un détecteur, lit ses mesures, voit « Activer » grisé (quatre yeux) ;
  - `essai.admin2` l'active avec un commentaire ; la page d'`essai.admin`, ouverte à côté, change sans rechargement ;
  - surveillance : « pas assez d'opérations notées », puis l'indice de stabilité après au moins 50 opérations passées
    au guichet de la copie par l'API (`essai.finances`) ;
  - un entraînement supervisé est refusé avec le message du service ;
  - `essai.admin2` retire le modèle avec un motif ; un second candidat est rejeté ;
  - le service Python arrêté : la page le dit, garde les réglages du serveur, grise les actions ;
  - Secrétariat et Engagements : pas de menu Modèles de fraude, adresse tapée → leur page d'accueil.
  Expected : aucun écart, aucune erreur dans la console du navigateur.
- [ ] **Step 3:** guide et mémoire ; arrêter Vite, le jar, le service Python et l'instance PostgreSQL ; supprimer
  `verif_modeles`.
