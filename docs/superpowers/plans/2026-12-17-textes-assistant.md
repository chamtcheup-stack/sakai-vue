# Textes de l'assistant — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> Exécution en ligne (superpowers:executing-plans), sans sous-agent, relue par moi : l'utilisateur a écrit « oui, je
> valide, écris le plan et rédige les textes ». Le serveur n'est pas sous git et l'utilisateur fait lui-même les commits
> du site : aucun commit dans ce plan. Le suivi est dans `scratchpad/textes/progress.md`.

**Goal:** dix textes internes de la SCE pour l'assistant, rédigés à partir du système, dont chaque fait vérifiable est
gardé par un test.

**Architecture:**
- Les textes sont des fichiers Markdown dans `src/main/resources/textes-assistant/` (serveur).
- Chaque fait vérifiable y est écrit dans une **phrase repère** au format fixe (tableau ci-dessous).
- Un test JUnit reconstruit les phrases dont la source est dans le serveur ; un test Vitest celles dont la source est dans
  le site.
- L'utilisateur enregistre ensuite les textes par la page Assistant.

**Tech Stack:** Java 21, JUnit 5, Jackson 3 (`tools.jackson.databind`) ; Vue 3, Vitest 2 (jsdom).

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-17-textes-assistant-design.md`

## Global Constraints

- Jamais « banque » pour la SCE ; « Relevé bancaire » reste permis (pièce venue de la banque du client).
- Rien d'inventé : chaque phrase vient du code ou des données. Là où le système ne dit rien (pénalités, délais de
  réponse…), le texte ne dit rien.
- Fraude : aucun seuil, et rien sur les opérations qui ne sont pas examinées.
- Libellés du site (`service/libelles.js`) ; pages écrites `page « Titre »` et menus `menu « Titre »`, avec les titres
  de `navigation.js`.
- Rôles nommés comme `RolesDeReference` : l'Administration, les Engagements, les Finances et comptabilité, le Secrétariat
  général, la Communication et marketing. Jamais un code (`ROLE_…`, `GERER_…`).
- Nombres comme le site : `5 000 000 FCFA`, `12 %`, `8,5 %` (espaces simples dans les fichiers, apostrophes droites).
- Forme :
  - première ligne `# Titre` (255 caractères au plus, titres différents sans tenir compte de la casse) ;
  - puis des paragraphes de prose de moins de 700 caractères, séparés par une ligne vide ;
  - ni autre titre `#`, ni tableau, ni liste ;
  - texte de 100 000 caractères au plus.
- Chaque paragraphe se comprend seul : le sujet est répété, jamais « ce produit » ni « ci-dessus ». Le serveur n'envoie
  à Claude que 4 passages de 800 caractères, sans retours à la ligne.
- Ne pas modifier `src/assets`, `FichePret.vue`, `FormulaireGarantie.vue`, `libelles.js`.
- Aucun appel à AWS, rien dans sce_db, aucun commit.
- Tests :
  - serveur par `scratchpad/outils/tester-srv4.sh` sur la copie ;
  - site par `npx vitest run --maxWorkers=2 --minWorkers=1`.

## Review Focus

1. Une phrase de prose (hors phrase repère) que le code contredit. Exemple : écrire qu'une demande hors des limites du
   produit peut être accordée, alors que `PretService.verifierEligibilite` refuse l'octroi. Chaque fait de prose se
   vérifie dans sa source avant d'être écrit (tâches 3 et 4, étape « vérifier »).
2. Un paragraphe qui ne se comprend pas seul, une fois coupé en passage. Chaque paragraphe se relit isolé (tâches 3
   et 4).
3. Le texte sur la fraude qui laisse passer un seuil ou une exclusion. Le test `alertesFraude` exige un texte sans aucun
   chiffre et sans le mot « seuil ».
4. Un texte refusé par la page au collage (longueur, caractères, titre déjà pris). L'essai de la tâche 6 enregistre les
   dix textes par la page.
5. Une question hors des textes, à laquelle l'assistant devrait répondre « Je ne trouve pas… ». Une question d'essai du
   guide le vérifie au premier vrai appel (tâche 5).

## Phrases repères (partagées par les textes et les tests)

`liste(a, b, c)` vaut « a, b et c » (« a » seul, « a et b » à deux). Avant toute recherche, les tests normalisent le
texte :
- `’` devient `'` ;
- les espaces insécables (U+00A0, U+202F) deviennent des espaces ;
- toute suite de blancs, retours à la ligne compris, devient un seul espace.

| Texte | Phrase repère | Source | Test |
|---|---|---|---|
| 01 | `{nom} : taux annuel de {taux} %, durée de {min} à {max} mois, montant de {min} à {max} FCFA.` (un par produit) | `produits.json` | JUnit |
| 01 | `L'endettement du client ne doit pas dépasser {33} % de son revenu mensuel.` | `PretService.ENDETTEMENT_MAX_POURCENT` | JUnit |
| 02 | `La durée demandée fait {360} mois au plus.` | `DemandePretService.DUREE_MAX_MOIS` | JUnit |
| 02 | `Le motif d'une annulation fait {255} caractères au plus.` | `DemandePretService.MOTIF_MAX` | JUnit |
| 02 | `Les statuts d'une demande de prêt sont : {liste}.` | `STATUTS_DEMANDE_PROPOSES` | Vitest |
| 03 | `Les statuts d'un prêt sont : {liste}.` | `STATUTS_PRET_PROPOSES` | Vitest |
| 03 | `Les statuts d'une échéance sont : {liste}.` | `statutEcheance` de A_VENIR, EN_RETARD, PAYEE | Vitest |
| 04 | `Le type et la description d'une garantie font chacun {255} caractères au plus.` | `GarantieService.TEXTE_MAX` | JUnit |
| 04 | `Les types de garantie sont : {liste}.` | `TYPES_GARANTIE` | Vitest |
| 05 | `Une promesse de paiement porte une date comprise entre le jour de la relance et {90} jours plus tard.` | `RelanceService.PROMESSE_MAX_JOURS` | JUnit |
| 05 | `Le commentaire d'une relance fait {500} caractères au plus.` | `RelanceService.COMMENTAIRE_MAX` | JUnit |
| 05 | `Les tranches de retard sont : {liste}.` | `TRANCHES` (`service/recouvrement.js`) | Vitest |
| 05 | `Les canaux de relance sont : {liste}.` | `CANAUX_RELANCE` | Vitest |
| 05 | `Les résultats d'une relance sont : {liste}.` | `RESULTATS_RELANCE` | Vitest |
| 05 | `Les états d'une promesse de paiement sont : {liste}.` | `etatPromesse` de A_VENIR, TENUE, NON_TENUE | Vitest |
| 06 | `Un dépôt par lot compte {20} fichiers au plus.` | `DocumentService.FICHIERS_PAR_LOT_MAX` | JUnit |
| 06 | `Les types de pièces sont : {liste}.` | `TYPES_PIECES_CLIENT` (`service/espaceClient.js`) | Vitest |
| 06 | `Les statuts d'un document sont : {liste}.` | `statutDocument` de EN_ATTENTE, INCOMPLET, ECHEC_LECTURE, VALIDE, REJETE | Vitest |
| 06 | `Les résultats du contrôle d'un champ lu sont : {liste}.` | `etatControle` de CONCORDE, DIFFERE, NON_LU, A_VERIFIER | Vitest |
| 06 | `Un document lu avec un score de confiance inférieur à {60} est signalé comme peu fiable.` | `SEUIL_PEU_FIABLE` (`service/documents.js`) | Vitest |
| 07 | `Les types d'opération sont : {liste}.` | `TransactionService.TYPE_DEPOT`, `TYPE_RETRAIT`, `TYPE_VIREMENT`, `TYPE_VERSEMENT`, `TYPE_REMBOURSEMENT`, `TYPE_ANNULATION` | JUnit |
| 07 | `Les statuts d'un compte sont : {liste}.` | `STATUTS_COMPTE_PROPOSES` | Vitest |
| 07 | `Les types de compte sont : {liste}.` | `TYPES_COMPTE` | Vitest |
| 08 | `Les niveaux d'une alerte de fraude sont : {liste}.` | `niveauRisque` de MOYEN, ELEVE | Vitest |
| 08 | `Les statuts d'une alerte de fraude sont : {liste}.` | `statutAlerte` de Nouvelle, En revue, Confirmée, Faux positif | Vitest |
| 09 | `{description}.` (un par rôle du personnel) | `RolesDeReference.description(role)` | JUnit |
| 10 | `{nom_agence} ({code_agence}) : {adresse}, {ville}. Téléphone : {telephone}.` (une par agence) | `agences.json` | JUnit |
| voir ci-dessous | `Qui peut {action} : {rôles}.` | `UtilisateurAutorise.permissionsDe` | JUnit |

**Phrases « Qui peut ».** Les rôles qui ont le droit sont listés dans cet ordre : Administration, Engagements, Finances
et comptabilité, Secrétariat général, Communication et marketing. Chacun est écrit avec son article, puis l'ensemble est
mis en forme par `liste`.

| Droit | Texte | Action |
|---|---|---|
| `GERER_PRODUITS` | 01 | créer ou modifier un produit de prêt |
| `DECIDER_DEMANDES` | 02 | accorder ou refuser une demande de prêt |
| `SAISIR_DEMANDES` | 02 | saisir ou annuler une demande de prêt au nom d'un client |
| `ENCAISSER_ECHEANCES` | 03 | encaisser une échéance |
| `GERER_PRETS` | 04 | ajouter ou modifier une garantie |
| `RELANCER_IMPAYES` | 05 | noter une relance |
| `VERIFIER_DOCUMENTS` | 06 | valider ou rejeter un document |
| `FAIRE_OPERATIONS` | 07 | enregistrer ou annuler une opération au Guichet |
| `GERER_COMPTES` | 07 | ouvrir, bloquer, débloquer ou fermer un compte |
| `TRAITER_FRAUDE` | 08 | traiter une alerte de fraude |
| `CONSULTER_DOCUMENTS` | 09 | interroger l'assistant |
| `GERER_ASSISTANT` | 09 | gérer les textes de l'assistant |
| `GERER_CLIENTS` | 09 | créer ou modifier la fiche d'un client |

**Les dix fichiers, avec leur titre :**
- `01-produits-de-pret.md` « Les produits de prêt de la SCE » ;
- `02-demande-de-pret.md` « La demande de prêt, du dépôt à la décision » ;
- `03-pret-echeances-paiements.md` « Le prêt accordé : échéances et paiements » ;
- `04-garanties.md` « Les garanties d'un prêt » ;
- `05-impayes-relances.md` « Les impayés et les relances » ;
- `06-pieces-documents.md` « Les pièces justificatives et la vérification des documents » ;
- `07-comptes-operations.md` « Les comptes et les opérations » ;
- `08-alertes-fraude.md` « Les alertes de fraude : les traiter » ;
- `09-roles.md` « Qui fait quoi à la SCE » ;
- `10-agences.md` « Les agences de la SCE ».

---

### Task 1: Test du serveur

**Files:**
- Create: `src/test/java/com/example/demo/rag/TextesAssistantTest.java`
- Modify:
  - `src/main/java/com/example/demo/service/PretService.java` : `ENDETTEMENT_MAX_POURCENT` devient `public` ;
  - `src/main/java/com/example/demo/service/DemandePretService.java` : `MOTIF_MAX` devient `public` ;
  - `src/main/java/com/example/demo/service/GarantieService.java` : `TEXTE_MAX` devient `public` ;
  - `src/main/java/com/example/demo/config/RolesDeReference.java` : ajout de `public static String description(String role)` ;
  - `scratchpad/outils/tester-srv4.sh` : passer aussi `-DargLine=-Dessai.mockaroo.dossier=…` aux tests ciblés.

**Interfaces:**
- Produces:
  - `RolesDeReference.description(String role)` : la description du rôle (`"Engagements : demandes de prêt, …"`),
    `null` pour un rôle inconnu ;
  - les phrases repères marquées JUnit dans le tableau.

- [ ] **Step 1: Écrire `TextesAssistantTest`**
  - Lecture :
    - les dix fichiers sont lus depuis le classpath (`/textes-assistant/<fichier>`, UTF-8) ;
    - `produits.json` et `agences.json` dans `Path.of(System.getProperty("essai.mockaroo.dossier", "donnees-mockaroo/generes"))`,
      avec `new ObjectMapper().readTree(Files.readString(...))`.
  - Aides du test :
    - `normaliser(String)` : normalisation du tableau ;
    - `liste(List<String>)` ;
    - `nombre(BigDecimal)` : groupes de 3 séparés par un espace, virgule décimale, zéros de fin retirés ;
    - `corps(fichier)` : le texte sans sa première ligne ;
    - `exiger(fichier, phrase)` : `assertTrue(normaliser(corps).contains(phrase), fichier + " doit contenir : " + phrase)`.
  - Méthodes, une par texte, pour que chaque tâche passe au vert les siennes :
    - `formatsDuTest()` :
      - `nombre(5000000) = "5 000 000"`, `nombre(8.5) = "8,5"`, `nombre(12.00) = "12"` ;
      - `liste([a]) = "a"`, `liste([a, b]) = "a et b"`, `liste([a, b, c]) = "a, b et c"` ;
      - chaque nom de rôle sans article (« Engagements »…) est le début de `RolesDeReference.description(role)` suivi
        de « : ».
    - `lesDixTextesRespectentLaForme()` :
      - les dix fichiers existent ;
      - la première ligne commence par `# ` ; titre ≤ `TexteAssistantService.TITRE_MAX` ; corps ≤ `TEXTE_MAX` ;
      - titres deux à deux différents en minuscules ;
      - aucun « banque » (casse ignorée) ;
      - aucune autre ligne ne commence par `#`, `|`, `- ` ou `* ` ;
      - chaque paragraphe (blocs séparés par une ligne vide) fait moins de 700 caractères une fois normalisé.
    - `produitsDePret`, `demandeDePret`, `pretEcheancesPaiements`, `garanties`, `impayesRelances`, `piecesDocuments`,
      `comptesOperations`, `alertesFraude`, `roles`, `agences` : les phrases JUnit et « Qui peut » de leur texte.
    - `alertesFraude` exige aussi : aucun chiffre (`\d`) et pas le mot « seuil » dans le corps de 08.
- [ ] **Step 2: Lancer, voir l'échec à la compilation**
  - Run : `bash scratchpad/outils/tester-srv4.sh tx1 TextesAssistantTest`
  - Expected : COMPILATION ERROR (`MOTIF_MAX`, `TEXTE_MAX`, `ENDETTEMENT_MAX_POURCENT`, `description`).
- [ ] **Step 3: Ouvrir les trois constantes, écrire `description`, passer l'argument Mockaroo aux tests ciblés du script**
- [ ] **Step 4: Relancer, voir l'échec attendu**
  - Run : `bash scratchpad/outils/tester-srv4.sh tx2 TextesAssistantTest`
  - Expected :
    - `formatsDuTest` passe ;
    - les 11 autres méthodes échouent sur un fichier introuvable dans `textes-assistant`.

### Task 2: Test du site

**Files:**
- Create: `frontend-bancaire/src/textesAssistant.spec.js`

**Interfaces:**
- Consumes :
  - `STATUTS_DEMANDE_PROPOSES`, `STATUTS_PRET_PROPOSES`, `statutEcheance`, `TYPES_GARANTIE`, `CANAUX_RELANCE`,
    `RESULTATS_RELANCE`, `etatPromesse`, `statutDocument`, `etatControle`, `STATUTS_COMPTE_PROPOSES`, `TYPES_COMPTE`,
    `niveauRisque`, `statutAlerte` (`@/service/libelles`) ;
  - `TRANCHES` (`@/service/recouvrement`), `TYPES_PIECES_CLIENT` (`@/service/espaceClient`),
    `SEUIL_PEU_FIABLE` (`@/service/documents`), `PAGES`, `SECTIONS` (`@/navigation`).
- Produces : les phrases repères marquées Vitest.

- [ ] **Step 1: Écrire `textesAssistant.spec.js`**
  - Lecture : `DOSSIER = join(process.cwd(), '..', 'src', 'main', 'resources', 'textes-assistant')`, fichiers `.md` lus
    sur le disque.
  - `describe.skipIf(!existsSync(join(process.cwd(), '..', 'src', 'main', 'resources')))` : sauté seulement si le site
    est copié sans le serveur.
  - Mêmes `normaliser`, `liste`, `corps` qu'en tâche 1.
  - Les `it` :
    - `compte dix textes` ;
    - un `it` par texte 02 à 08, avec ses phrases Vitest ;
    - `ne nomme que des pages et des menus du site` : chaque `page « X »` a un X dans les titres de `PAGES`, chaque
      `menu « X »` un X dans les titres de `SECTIONS`, et l'ensemble des textes nomme au moins une page.
  - Les libellés se lisent par `.libelle` (forme de `lire` dans `libelles.js`) ou par `.map(({ libelle }) => libelle)`.
- [ ] **Step 2: Lancer, voir l'échec**
  - Run : `npx vitest run src/textesAssistant.spec.js` (depuis `frontend-bancaire`).
  - Expected : FAIL, aucun fichier `.md`. Le `describe` n'est pas sauté.

### Task 3: Textes 01 à 05 (le crédit)

**Files:**
- Create: `src/main/resources/textes-assistant/01-produits-de-pret.md` à `05-impayes-relances.md`.

**Interfaces:**
- Consumes : les phrases repères des textes 01 à 05 et leurs « Qui peut ».

- [ ] **Step 1: Vérifier, dans les sources, chaque fait de prose à écrire**
  - Les sources sont celles de la spec. En particulier, `PretService.verifierEligibilite` :
    - revenu mensuel obligatoire ;
    - montant et durée dans les limites du produit, sinon l'octroi est refusé ;
    - endettement = charges mensuelles + mensualités des prêts en cours + nouvelle mensualité, rapporté au revenu.
  - Les autres sources :
    - la mensualité constante et la dernière échéance qui solde le capital ;
    - le déblocage ;
    - le passage d'une échéance « En retard » ;
    - le prêt « Remboursé » ;
    - les règles des garanties (refus sur un prêt remboursé) ;
    - l'annulation par le client ou par la SCE ;
    - l'avertissement hors limites à la saisie (`NouvelleDemande.vue`) ;
    - les relances et l'état d'une promesse.
  - Un fait qu'aucune source ne confirme n'est pas écrit.
- [ ] **Step 2: Écrire les cinq textes**
  - Prose, phrases repères comprises.
  - Les pages sont nommées `page « … »` : « Demandes de prêt », « Mes demandes de prêt », « Prêts et échéances »,
    « Recouvrement ».
- [ ] **Step 3: Relire chaque paragraphe isolé**
  - Il doit se comprendre seul, sans « ce », « celle-ci » ni « ci-dessus » pour désigner un sujet hors du paragraphe.
- [ ] **Step 4: Lancer les tests des cinq textes**
  - Run : `bash scratchpad/outils/tester-srv4.sh tx3 "TextesAssistantTest#formatsDuTest+produitsDePret+demandeDePret+pretEcheancesPaiements+garanties+impayesRelances"`,
    puis `npx vitest run src/textesAssistant.spec.js`.
  - Expected :
    - JUnit : 6 sur 6 ;
    - Vitest : les `it` 02 à 05 et celui des pages passent ; `compte dix textes` et les `it` 06 à 08 échouent encore.

### Task 4: Textes 06 à 10

**Files:**
- Create: `src/main/resources/textes-assistant/06-pieces-documents.md` à `10-agences.md`.

- [ ] **Step 1: Vérifier, dans les sources, chaque fait de prose à écrire**
  - Documents :
    - dépôt par le client (une pièce) et par le Secrétariat général (lot) ;
    - lecture automatique, champs lus, statut Illisible ;
    - décision de validation ou de rejet (`DocumentService`, page « Documents », `MesDocuments.vue`).
  - Comptes :
    - numéro CM suivi de 10 chiffres (`CompteService`, écrit en prose : aucune constante à tester) ;
    - virement du client (`VirementClientService`) : depuis ses comptes vers un numéro de compte de la SCE, mot de passe
      redemandé.
  - Fraude : la Console de fraude et ses actions (page « Console de fraude »).
  - Rôles : la page d'accueil de chacun, d'après `ORDRE_ACCUEIL` (`navigation.js`) et leurs droits. Elle est écrite en
    prose : aucune source unique à tester.
- [ ] **Step 2: Écrire les cinq textes, puis relire chaque paragraphe isolé (comme en tâche 3)**
  - 08 : aucun chiffre, aucun seuil, rien sur les opérations non examinées.
- [ ] **Step 3: Lancer les deux tests en entier**
  - Run : `bash scratchpad/outils/tester-srv4.sh tx4 TextesAssistantTest`, puis
    `npx vitest run src/textesAssistant.spec.js src/vocabulaire.spec.js`.
  - Expected : JUnit 12 sur 12 ; Vitest, tous les `it` passent.

### Task 5: Guide et questions d'essai

**Files:**
- Modify: `GUIDE_FRONTEND.md` (partie 18, nouvelle sous-partie « Textes de départ »).

- [ ] **Step 1: Écrire la sous-partie**
  - Où sont les textes et comment ils sont gardés (phrases repères, deux tests).
  - Avant d'enregistrer, vérifier les produits et les agences dans la page « La SCE ».
  - L'enregistrement par l'administrateur dans Assistant › Textes : titre = première ligne sans « # », texte = le reste.
    Un titre déjà pris est refusé.
  - Une douzaine de questions d'essai, chacune avec sa réponse attendue et son texte source. Au moins une question
    hors des textes, qui doit recevoir « Je ne trouve pas cette information dans les textes de l'entreprise. ».
- [ ] **Step 2: Vérifier les réponses attendues**
  - Chaque réponse attendue se retrouve mot pour mot dans le texte cité : `grep` du fait dans le fichier.

### Task 6: Essai sur la copie jetable, puis vérification complète

**Files:**
- Create: `scratchpad/captures/textes-assistant.mjs`, d'après `captures/assistant.mjs`. Les lignes d'identifiants sont
  copiées par programme, jamais affichées.

- [ ] **Step 1: Préparer l'essai**
  - Base neuve `verif_textes` restaurée depuis `scratchpad/base-mockaroo-essai.dump` dans le cluster `pg-modeles`
    (port 55433) : V7 s'y applique au démarrage.
  - Jar construit par `tester-srv4.sh txjar --jar`, démarré avec `app.rag.provider=essai`.
  - Site par `npx vite`.
- [ ] **Step 2: Parcours Edge**
  - Connexion d'essai.admin (« Personnel de la SCE »), page « Assistant », onglet des textes.
  - Les dix fichiers sont collés un à un (titre et texte), puis enregistrés, chacun avec son message de réussite.
  - La liste montre les dix titres.
  - Une question (« Quel est le taux annuel du Crédit immobilier ? ») montre une réponse et ses sources.
  - Je regarde les captures.
  - Expected : aucun écart.
- [ ] **Step 3: Tout arrêter**
  - J'arrête le jar, Vite (avec son `node` et son `esbuild`) et le cluster, par leurs pid.
  - Je vérifie les ports 8090, 5180 et 55433 en IPv4 et en IPv6 (`Get-NetTCPConnection`).
- [ ] **Step 4: Vérification complète**
  - Run :
    - suite serveur complète `tester-srv4.sh txfin` ;
    - `npx vitest run --maxWorkers=2 --minWorkers=1` ;
    - `npx eslint src` ;
    - `npx prettier --check` sur `src/textesAssistant.spec.js` ;
    - marques VS Code.
  - Expected : tout est vert, sans marque nouvelle.
- [ ] **Step 5: Relecture finale par moi, mémoire, compte rendu**
