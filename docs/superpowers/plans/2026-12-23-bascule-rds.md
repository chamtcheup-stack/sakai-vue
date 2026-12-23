# Étape 6 de la migration : bascule vers RDS — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** préparer le code pour que l'application tourne sur RDS : l'écran de migration compare alors la base locale
figée, lue par une deuxième connexion en lecture seule, à RDS, avec la règle adaptée ; le script de démarrage suit
`secrets.properties`.

**Architecture :** `ComparateurService` choisit la base « locale » (réglages `app.migration.source.*`, sinon la base de
l'application), repère seul la bascule (sa propre base est la base cloud) et refuse les configurations qui ne
prouveraient rien. `MigrationService` applique la règle d'avant ou d'après la bascule et journalise l'échec de la base
locale (`CONNEXION_SOURCE`). Le site lit deux nouveaux champs de la vue d'ensemble ; le script de démarrage n'impose
plus la base locale qu'avec `-Locale`.

**Tech Stack :** Spring Boot 4.1.3 (JdbcTemplate, SingleConnectionDataSource, pilote pgjdbc), JUnit 5, Mockito, H2
(tests) ; Vue 3, PrimeVue, Vitest ; PowerShell 5.1.

**Spec :** `frontend-bancaire/docs/superpowers/specs/2026-12-22-bascule-rds-design.md`, validée le 2026-12-22 (« oui, je
valide, écris le plan et implémente »).

Hors de ce plan (plus tard, sur accord ; voir la spec) : les trois lignes `app.migration.source.*` de
`secrets.properties`, la procédure de bascule, `fraude-ml\config_locale.bat`, le parcours du site sur RDS.

## Global Constraints

- Pas de branche ni de commit : l'utilisateur commite lui-même. La ligne du registre remplace l'étape « Commit ».
- Pendant toutes les vérifications : aucun appel à AWS (`app.rag.provider=essai`, `app.ocr.provider=essai`), aucune
  connexion à sce_db locale ni à RDS. Seul PostgreSQL permis : le cluster jetable `pg-textes`, port 55433.
- `secrets.properties` et `fraude-ml\config_locale.bat` ne changent pas dans ce plan.
- Jamais l'adresse de RDS ni un mot de passe dans une sortie, un fichier suivi par Git ou un document. Adresses
  d'exemple : `*.exemple.test`.
- La SCE n'est jamais appelée « banque ».
- Toute marque VS Code compte, avertissements compris ; ESLint et Prettier propres.
- Messages du serveur avec l'apostrophe droite `'`, comme les messages existants ; textes du site avec `’`.
- Encodages conservés : Java en UTF-8 sans BOM, CRLF ; `application.properties` en LF ; `secrets.exemple.properties`
  en CRLF, sans accents ; `demarrer-backend.ps1` en UTF-8 avec BOM, CRLF ; site et `GUIDE_FRONTEND.md` en LF.
- Tests du serveur : `bash /c/Users/Admin/AppData/Local/Temp/claude/a63641ed525559b3/1de6f78e-ef96-4dd5-bafe-a5b9d7598e49/scratchpad/outils/tester-srv4.sh <nom> [Classe,Classe]`,
  noté `tester-srv4.sh` plus bas (copie du code, H2, Maven hors ligne ; sortie dans `scratchpad/srv4-<nom>.txt`).
  Jamais deux lancements à la fois.
- Vitest sur ce poste : `npx vitest run <fichiers> --maxWorkers=2 --minWorkers=1`, dans `frontend-bancaire`.
- Ne pas toucher `frontend-bancaire/src/assets`.

## Review Focus

1. `app.migration.source.url` qui désigne la base cloud (la ligne 18 recopiée par erreur) : refus, jamais RDS comparé
   à lui-même — `testerSourceQuiDesigneLeCloud` (Task 1), `testerVerificationRefuseeSiLaSourceEstLeCloud` (Task 2).
2. PostgreSQL local arrêté après la bascule : « Base locale injoignable : … », journal `CONNEXION_SOURCE`, alerte
   `base-locale` et non `base-cloud` — `testerSourceInjoignable` (Task 1),
   `testerSourceInjoignableJournaliseeEtSignalee` (Task 2).
3. Écran ouvert après la bascule alors que la dernière vérification date d'avant : le bandeau suit la configuration du
   moment, pas la vérification — test « après la bascule, annonce la base cloud… » (Task 3), vérification du 28/11.
4. Retour arrière (application revenue sur la base locale, source toujours renseignée) : on n'est pas « après la
   bascule », donc « Plus de lignes dans le cloud » reste une erreur — `testerRetourArriere` (Task 1).
5. Script lancé avec `-Locale -Rds`, ou avec `-Locale` après la bascule : refus, ou avertissement ; aucune ligne
   affichée ne contient l'adresse ni le mot de passe — cas 6 à 8 du test du script (Task 4).

---

### Task 1 : ComparateurService — base locale, repérage de la bascule, refus

**Files :**
- Modify : `src/main/java/com/example/demo/service/ComparateurService.java`
- Modify : `src/main/resources/application.properties` (après la ligne 121)
- Modify : `secrets.exemple.properties` (après la ligne 17)
- Modify : `src/test/java/com/example/demo/integration/ApplicationSurH2.java` (après les lignes 52-54)
- Create : `src/test/java/com/example/demo/service/BasesH2.java` (utilitaire de test)
- Create : `src/test/java/com/example/demo/service/ComparateurLectureSeulePostgresTest.java`
- Test : `src/test/java/com/example/demo/service/ComparateurServiceTest.java`

**Interfaces :**
- Produces :
  - constructeur `ComparateurService(DataSource dataSource, @Value("${spring.datasource.url:}") String urlApplication,
    String urlCloud, String utilisateurCloud, String motDePasseCloud, @Value("${app.migration.source.url:}") String
    urlSource, @Value("${app.migration.source.utilisateur:}") String utilisateurSource,
    @Value("${app.migration.source.mot-de-passe:}") String motDePasseSource, String tablesConfigurees, String
    tablesExclues)` (les autres `@Value` ne changent pas) ;
  - `public boolean sourceConfiguree()` : adresse de la source non vide ;
  - `public boolean apresBascule()` : `cloudConfigure() && memeBase(urlApplication, urlCloud)` ;
  - `public String refusDeConfiguration()` : `MESSAGE_SOURCE_NON_CONFIGUREE` après la bascule sans source ;
    `MESSAGE_SOURCE_EGALE_CLOUD` quand la source est renseignée et `memeBase(urlSource, urlCloud)` ; `null` sinon,
    donc toujours `null` quand le cloud n'est pas configuré ;
  - `static boolean memeBase(String a, String b)` ;
  - constantes `MESSAGE_SOURCE_NON_CONFIGUREE`, `MESSAGE_SOURCE_EGALE_CLOUD`, `BASE_LOCALE = "locale"`,
    `BASE_CLOUD = "cloud"` ;
  - `ResultatComparaison` gagne un 7ᵉ champ, `String baseEnErreur` (`BASE_LOCALE`, `BASE_CLOUD` ou `null`) ;
  - `SingleConnectionDataSource ouvrirBaseLocale()`, visibilité paquet.

Textes exacts :
- `MESSAGE_SOURCE_NON_CONFIGUREE` : « L'application tourne sur la base cloud : renseignez la base locale
  (app.migration.source.url, app.migration.source.utilisateur et app.migration.source.mot-de-passe) dans
  secrets.properties pour vérifier la migration. »
- `MESSAGE_SOURCE_EGALE_CLOUD` : « La base locale (app.migration.source.url) désigne la base cloud : la comparaison ne
  prouverait rien. Renseignez la base locale, figée, dans secrets.properties. »
- Échec de la source : « Base locale injoignable : » suivi de la cause, comme « Base cloud injoignable : ».

- [ ] **Step 1 : écrire les tests qui échouent**

`BasesH2` : `static String url(String nom)` renvoie
`jdbc:h2:mem:<nom>;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1` ; `static void table(String url, String
nom, int lignes)` crée la table `nom (id int)` et y met `lignes` lignes (JdbcTemplate sur
`DriverManagerDataSource(url, "sa", "")`). Chaque test a ses propres noms de base : les bases en mémoire vivent aussi
longtemps que la JVM.

Dans `ComparateurServiceTest`, le champ existant passe au nouveau constructeur (application, cloud et source vides),
puis :

```java
@Test
public void testerMemeBase() {
    String rds = "jdbc:postgresql://sce.abc.eu-west-1.rds.exemple.test:5432/sce_db";
    assertTrue(ComparateurService.memeBase(rds, rds + "?sslmode=require"));
    assertTrue(ComparateurService.memeBase(rds, "jdbc:postgresql://SCE.abc.eu-west-1.RDS.exemple.test/sce_db"));
    assertFalse(ComparateurService.memeBase(rds, "jdbc:postgresql://sce.abc.eu-west-1.rds.exemple.test:5432/autre"));
    assertFalse(ComparateurService.memeBase(rds, "jdbc:postgresql://localhost:5432/sce_db"));
    assertFalse(ComparateurService.memeBase(rds, "jdbc:postgresql://sce.abc.eu-west-1.rds.exemple.test:5433/sce_db"));
    assertFalse(ComparateurService.memeBase(rds, ""));
    assertFalse(ComparateurService.memeBase("", ""));
    assertTrue(ComparateurService.memeBase("jdbc:h2:mem:a;MODE=PostgreSQL", "jdbc:h2:mem:a;DB_CLOSE_DELAY=-1"));
    assertFalse(ComparateurService.memeBase("jdbc:h2:mem:a", "jdbc:h2:mem:b"));
}
```

- `testerComparaisonAvecLaBaseLocale` : trois bases H2 ; application : `t_app_seule` (1 ligne) ; locale : `t1` (3) et
  `t2` (4) ; cloud : `t1` (5) et `t2` (4) ; application différente du cloud. Attendu : `sourceConfiguree()` vrai,
  `apresBascule()` faux, `comptageLocal` = `{t1=3, t2=4}` (liste et comptes pris dans la base locale, sans
  `t_app_seule`), `comptageCloud` = `{t1=5, t2=4}`, `erreur` nulle.
- `testerApresBasculeSansSource` : application = cloud (même base H2), source vide. Attendu : `apresBascule()` vrai,
  `refusDeConfiguration()` = `MESSAGE_SOURCE_NON_CONFIGUREE` ; `comparer()` : ce message dans `erreur`,
  `comptageLocal` et `comptageCloud` vides.
- `testerSourceQuiDesigneLeCloud` : source = adresse du cloud. Attendu : `refusDeConfiguration()` =
  `MESSAGE_SOURCE_EGALE_CLOUD` ; `comparer()` : ce message, rien compté.
- `testerSourceInjoignable` : source `jdbc:h2:mem:<nom>;IFEXISTS=TRUE` (base inexistante, aucune connexion réseau).
  Attendu : `erreur` commence par « Base locale injoignable : », `baseEnErreur` = `"locale"`.
- `testerCloudInjoignable` : source joignable, cloud `jdbc:h2:mem:<nom>;IFEXISTS=TRUE`. Attendu : « Base cloud
  injoignable : », `baseEnErreur` = `"cloud"`.
- `testerRetourArriere` : application et source = la même base locale, cloud configuré et différent. Attendu :
  `apresBascule()` faux, `refusDeConfiguration()` nul.

`ComparateurLectureSeulePostgresTest` : `assumeTrue` sur la variable d'environnement `ESSAI_PG_URL` ; une adresse qui
contient `sce_db` est refusée (`assertFalse`). Source = `ESSAI_PG_URL`, utilisateur `ESSAI_PG_USER` (défaut
`postgres`), mot de passe vide. Sur `ouvrirBaseLocale()` : `SHOW transaction_read_only` vaut `on`, et
`CREATE TABLE essai_ecriture (id int)` lève une `DataAccessException` dont la `SQLException` porte le SQLState `25006`.

- [ ] **Step 2 : les voir échouer**

Run : `tester-srv4.sh t1-rouge ComparateurServiceTest`
Expected : échec de compilation (constructeur à 10 arguments, `memeBase`, `apresBascule`, `BasesH2`… inconnus).

- [ ] **Step 3 : implémenter**

- Réglages : les quatre lignes de la spec (§ Réglages) dans `application.properties` après la ligne 121 ; dans
  `secrets.exemple.properties`, une ligne d'explication sans accent puis les trois clés vides ; les trois clés vides
  dans `ApplicationSurH2`.
- `memeBase` : deux adresses `jdbc:postgresql://` sont la même base si le serveur (en minuscules), le port (5432 s'il
  manque) et le nom de la base sont égaux, sans tenir compte de ce qui suit « ? » ; pour un autre pilote, les adresses
  sont comparées jusqu'au premier « ; » ou « ? » ; une adresse vide n'égale rien.
- `comparer()` : si `refusDeConfiguration()` n'est pas nul, le résultat porte ce message et rien n'est compté. Sinon,
  la base locale est `ouvrirBaseLocale()` si la source est renseignée, la base de l'application sinon ; la liste des
  tables (quand `app.migration.tables` est vide) et le comptage local viennent de cette base. Échec de la source :
  « Base locale injoignable : » + cause, `BASE_LOCALE`. Cloud non configuré : comportement actuel (comptage local et
  `MESSAGE_NON_CONFIGURE`). Échec du cloud : message actuel, `BASE_CLOUD`. Les sources ouvertes sont détruites dans
  `finally`.
- `ouvrirBaseLocale()` : `SingleConnectionDataSource(urlSource, utilisateurSource, motDePasseSource, true)` ; pour
  `jdbc:postgresql:`, propriétés `readOnly=true` et `readOnlyMode=always`, plus les délais du cloud (connexion 10 s,
  identification 15 s, lecture 120 s). `delaisDeConnexion` reçoit l'adresse en paramètre.
- `tablesAComparer()`, publique mais sans appelant hors de la classe, devient privée et reçoit le `JdbcTemplate` de la
  base locale.

- [ ] **Step 4 : les voir passer**

Run : `tester-srv4.sh t1-vert ComparateurServiceTest,MatriceDroitsIntegrationTest`
Expected : `BUILD SUCCESS`, aucun échec.

- [ ] **Step 5 : lecture seule, sur le PostgreSQL jetable**

Démarrer `pg-textes` sur le port 55433 (puis chercher « could not open file » dans `pg-textes.log` ; si présent,
recréer le cluster par initdb). Puis :
Run : `ESSAI_PG_URL=jdbc:postgresql://localhost:55433/postgres tester-srv4.sh t1-ro ComparateurLectureSeulePostgresTest`
Expected : 1 test, 0 échec, 0 ignoré. Ensuite, arrêter `pg-textes` (`pg_ctl stop -m fast`).

Completion : `tester-srv4.sh t1 ComparateurServiceTest,MatriceDroitsIntegrationTest`.

### Task 2 : MigrationService — règle après la bascule, échec de la base locale, vue d'ensemble

**Files :**
- Modify : `src/main/java/com/example/demo/service/MigrationService.java`
- Test : `src/test/java/com/example/demo/service/MigrationServiceTest.java`

**Interfaces :**
- Consumes (Task 1) : `cloudConfigure()`, `apresBascule()`, `sourceConfiguree()`, `refusDeConfiguration()`,
  `ResultatComparaison.baseEnErreur()`, `ComparateurService.BASE_LOCALE`.
- Produces :
  - `public static final String TYPE_CONNEXION_SOURCE = "CONNEXION_SOURCE"` ;
  - `public static EtatTable determinerEtat(String nomTable, Long nbLignesLocal, Long nbLignesCloud, boolean
    apresBascule)`, qui remplace la version à trois arguments ;
  - `VueEnsembleMigration` gagne `boolean apresBascule` et `boolean sourceConfiguree`, juste après `cloudConfigure`
    (JSON : `apresBascule`, `sourceConfiguree`).

- [ ] **Step 1 : écrire les tests qui échouent**

`testerDeterminerEtat` existant : les six appels reçoivent `false`, mêmes attendus. Puis :

```java
@Test
public void testerDeterminerEtatApresLaBascule() {
    var egal = MigrationService.determinerEtat("clients", 180L, 180L, true);
    assertEquals("TERMINE", egal.statut());
    assertEquals("Migration terminée : 180 ligne(s) des deux côtés", egal.message());
    var plus = MigrationService.determinerEtat("journal_connexions", 29L, 31L, true);
    assertEquals("TERMINE", plus.statut());
    assertEquals("Migration terminée : 29 ligne(s) copiée(s), + 2 ajoutée(s) depuis la bascule", plus.message());
    var moins = MigrationService.determinerEtat("clients", 12L, 9L, true);
    assertEquals("ERREUR", moins.statut());
    assertEquals("3 ligne(s) de moins que la base locale (9 sur 12) : copie incomplète, ou suppression faite sur RDS"
            + " depuis la bascule", moins.message());
    assertEquals("ERREUR", MigrationService.determinerEtat("clients", 12L, null, true).statut(), "absente du cloud");
    assertEquals("ERREUR", MigrationService.determinerEtat("clients", null, 3L, true).statut(), "absente en local");
    assertEquals("TERMINE", MigrationService.determinerEtat("vide", 0L, 0L, true).statut());
}
```

Avec Mockito (`ComparateurService`, `JournalService`, `AlerteService` et le dépôt du journal simulés ;
`cloudConfigure()` vrai) :
- `testerVerificationRefuseeApresBasculeSansSource` : `refusDeConfiguration()` renvoie
  `MESSAGE_SOURCE_NON_CONFIGUREE` → `ValidationException` portant ce message ; `comparer()` jamais appelé ; aucun appel
  au journal ni aux alertes.
- `testerVerificationRefuseeSiLaSourceEstLeCloud` : la même chose avec `MESSAGE_SOURCE_EGALE_CLOUD`.
- `testerSourceInjoignableJournaliseeEtSignalee` : `comparer()` renvoie l'erreur « Base locale injoignable : refus »,
  `baseEnErreur` = `"locale"` → `journaliser("CONNEXION_SOURCE", "ERREUR", "Base locale injoignable : refus", 7L)` et
  `signaler("migration_erreur", "Base locale injoignable : refus", "base-locale")` ; le résultat porte l'erreur, sans
  vue.
- `testerCloudInjoignableInchange` : la même chose avec `"cloud"` → `CONNEXION_CLOUD` et `base-cloud`.
- `testerVerificationApresLaBascule` : `apresBascule()` vrai ; local `{journal_connexions=29, clients=180}`, cloud
  `{journal_connexions=31, clients=180}` → `journaliserTout` reçoit deux lignes `TERMINE` aux messages du test
  précédent ; `signaler` jamais appelé.
- `testerVueEnsembleDitLaBascule` : aucune vérification au journal ; `apresBascule()` vrai, `sourceConfiguree()` faux
  → la vue porte `apresBascule` vrai et `sourceConfiguree` faux.

- [ ] **Step 2 : les voir échouer**

Run : `tester-srv4.sh t2-rouge MigrationServiceTest`
Expected : échec de compilation (`determinerEtat` à quatre arguments, `TYPE_CONNEXION_SOURCE`, accesseurs de la vue).

- [ ] **Step 3 : implémenter**

- `determinerEtat` : les messages exacts de la spec (§ État d'une table) ; M est l'écart en valeur absolue.
- `verifierMigration` : cloud non configuré → refus actuel ; puis `refusDeConfiguration()` non nul →
  `ValidationException`, sans journal ; erreur de comparaison → type et référence selon `baseEnErreur` (`BASE_LOCALE`
  → `TYPE_CONNEXION_SOURCE` et `base-locale` ; sinon `TYPE_CONNEXION_CLOUD` et `base-cloud`) ; sinon
  `determinerEtat(…, comparateur.apresBascule())` pour chaque table.
- `construireVue` : les deux champs viennent de `comparateur.apresBascule()` et `comparateur.sourceConfiguree()`
  (configuration du moment, même pour une vérification ancienne).

- [ ] **Step 4 : les voir passer**

Run : `tester-srv4.sh t2 MigrationServiceTest,ComparateurServiceTest,MatriceDroitsIntegrationTest`
Expected : `BUILD SUCCESS`, aucun échec.

Completion : la même commande.

### Task 3 : Site — écran Migration, tuile, libellé du journal, écart signé

**Files :**
- Modify : `frontend-bancaire/src/service/format.js`, `frontend-bancaire/src/service/libelles.js`,
  `frontend-bancaire/src/components/supervision/MigrationCloud.vue`, `frontend-bancaire/src/views/Supervision.vue`
- Test : `frontend-bancaire/src/service/format.spec.js`, `frontend-bancaire/src/service/libelles.spec.js`,
  `frontend-bancaire/src/views/Supervision.spec.js`

**Interfaces :**
- Consumes (Task 2) : champs `apresBascule` et `sourceConfiguree` de `GET /dashboard/migration` ; type
  `CONNEXION_SOURCE` au journal.
- Produces : `export function nombreSigne(valeur)` dans `format.js`.

Textes exacts :
- bandeau : « L’application tourne sur la base cloud depuis la bascule. La base locale, figée, sert de référence : une
  table est à jour si le cloud a au moins toutes ses lignes. »
- sans base locale : « L’application tourne sur la base cloud, mais la base locale n’est pas renseignée : la
  vérification et la comparaison sont impossibles. Les réglages app.migration.source.* se renseignent dans
  secrets.properties, sur le serveur. »
- comparaison : « Après la bascule, des lignes en plus dans le cloud sont normales : ce sont les opérations faites
  depuis. »
- tuile : « Base locale non configurée », niveau `info` ; journal : « Connexion à la base locale ».

- [ ] **Step 1 : écrire les tests qui échouent**

- `format.spec.js` : `simple(nombreSigne(2))` → `'+2'` ; `-3` → `'-3'` ; `0` → `'0'` ; `-1234` → `'-1 234'` ; `null` et
  `undefined` → `'—'`.
- `libelles.spec.js` : `typeOperation('CONNEXION_SOURCE')` → `'Connexion à la base locale'`.
- `Supervision.spec.js`, onglet Migration, sur le modèle de « vérifie la migration à la demande » :
  - « après la bascule, annonce la base cloud et signe les écarts » : `MIGRATION` avec `apresBascule: true`,
    `sourceConfiguree: true` et une table `journal_connexions` 29/31 `TERMINE` (vérification du 28/11 gardée : Review
    Focus 3) → le bandeau est affiché ; la cellule Écart (5ᵉ colonne) de cette ligne vaut `+2` ; les deux boutons sont
    actifs.
  - « après la bascule sans base locale, le dit et grise les deux boutons » : `apresBascule: true`,
    `sourceConfiguree: false` → le message ; `disabled` sur « Comparer les deux bases » et « Vérifier maintenant » ; la
    tuile « Avancement de la migration » dit « Base locale non configurée ».
  - « l’écart se lit cloud moins local, « — » si la table manque d’un côté » : `MIGRATION` plus une table `prets`
    7/`null` → `clients` (120/100) `-20`, `comptes` `0`, `prets` `—`.
  - « après la bascule, la comparaison rappelle que des lignes en plus sont normales » : clic sur « Comparer les deux
    bases », réponse de `GET /dashboard/comparateur` avec un écart `journal_connexions` 29/31 → la phrase est
    affichée ; avec la vue d'avant la bascule, elle ne l'est pas.

- [ ] **Step 2 : les voir échouer**

Run (dans `frontend-bancaire`) : `npx vitest run src/service/format.spec.js src/service/libelles.spec.js src/views/Supervision.spec.js --maxWorkers=2 --minWorkers=1`
Expected : les nouveaux tests échouent (`nombreSigne` absent, libellé brut, textes absents, écart « 20 ») ; les
anciens passent.

- [ ] **Step 3 : implémenter**

- `nombreSigne` : `Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0, signDisplay: 'exceptZero' })` ; « — » pour
  une valeur absente, avec la même `absente()` que `nombre`.
- `MigrationCloud.vue` : écart = cloud − local, `null` si l'un manque, affiché par `nombreSigne` ; `apresBascule` et
  `sansSource` (après la bascule, sans base locale) calculés depuis `vue` ; boutons `:disabled="!cloud || sansSource"` ;
  bandeau `Message` info après la bascule avec base locale ; message info sans base locale ; phrase en tête de la
  section Comparaison après la bascule.
- `Supervision.vue`, `tuileMigration` : juste après le cas `!vue.cloudConfigure`, le cas
  `vue.apresBascule && !vue.sourceConfiguree` donne `{ niveau: 'info', etat: 'Base locale non configurée' }`.
- `libelles.js` : `CONNEXION_SOURCE: 'Connexion à la base locale'` dans `OPERATIONS`.

- [ ] **Step 4 : les voir passer, puis ESLint et Prettier**

Run : la commande du Step 2. Expected : tout passe.
Run : `npx eslint <les 7 fichiers>` puis `npx prettier --check <les 7 fichiers>`. Expected : aucune remarque.

Completion : la commande du Step 2.

### Task 4 : Script de démarrage

**Files :**
- Modify : `demarrer-backend.ps1` ; `demarrer-backend.cmd` (commentaire de la ligne 2, sans accents)
- Test : `C:\Users\Admin\AppData\Local\Temp\claude\a63641ed525559b3\1de6f78e-ef96-4dd5-bafe-a5b9d7598e49\scratchpad\tester-demarrer-backend.ps1`
  (hors du dépôt ; UTF-8 avec BOM)

**Interfaces :**
- Produces : fonctions chargées par `. .\demarrer-backend.ps1` sans rien lancer (le corps du script ne s'exécute que
  si `$MyInvocation.InvocationName -ne '.'`) :
  - `Get-BaseDesignee([string]$Fichier)` → `'locale'` ou `'cloud'` : la dernière ligne `spring.datasource.url` active
    (non commentée), `\:` lu comme `:` ; locale si le serveur est `localhost`, `127.0.0.1` ou `[::1]` ; sans ligne
    active, `'locale'` (valeur de `application.properties`) ;
  - `Read-MotDePasseLocal([string]$Fichier)` → la valeur de la première ligne `spring.datasource.password` active
    (expression actuelle), ou `$null` ;
  - `Get-PlanDeLancement([string]$Designee, [bool]$Locale, [bool]$PostgresRepond, [string]$Serveur)` →
    `[pscustomobject]@{ Arret; ImposerLocale; Lignes }`, `Lignes` faites d'objets `Texte` et `Couleur`.

Règles du plan de lancement (`-Rds` vaut « sans option ») :

| Cas | Arret | ImposerLocale | Lignes |
|---|---|---|---|
| sans option, désignée locale, PostgreSQL répond | non | non | « Base : locale » |
| sans option, désignée locale, PostgreSQL muet | oui | non | le message actuel « PostgreSQL ne répond pas (`$Serveur`)… » |
| sans option, désignée cloud | non | non | « Base : cloud (réglages de secrets.properties) » ; si PostgreSQL est muet, en jaune : « PostgreSQL local ne répond pas : la vérification de la migration sera impossible (Supervision › Migration). » |
| `-Locale`, PostgreSQL répond | non | oui | « Base : locale » ; si désignée cloud, en jaune : « Attention : secrets.properties désigne la base cloud. La base locale est figée depuis la bascule : ce qui sera saisi ici n'ira pas sur RDS. » |
| `-Locale`, PostgreSQL muet | oui | non | le message actuel |

Corps du script : `-Locale` avec `-Rds` → « Choisissez -Locale ou -Rds, pas les deux. » et code 1, avant tout le
reste ; puis les contrôles actuels (port, `secrets.properties`), la base désignée, le test du port de PostgreSQL, le
plan (lignes affichées, arrêt en code 1, variables d'environnement si `ImposerLocale`), et `mvnw.cmd`. L'en-tête est
récrit (les trois façons de lancer, et pourquoi le fichier fait foi).

- [ ] **Step 1 : écrire le test qui échoue**

Le test écrit de faux `secrets.properties` dans le scratchpad (serveur `sce.abc.eu-west-1.rds.exemple.test`, faux mot
de passe), charge le script par `.`, et affiche « OK n/8 » ou les cas en échec (code 1) :
1. avant la bascule (locale active, RDS commentée) → `locale` ;
2. après la bascule (les deux actives, RDS en dernier) → `cloud` ;
3. `localhost\:5432`, `127.0.0.1` et `[::1]` → `locale` ;
4. aucune ligne active → `locale` ;
5. `Read-MotDePasseLocal` → la première valeur active, une ligne commentée placée avant étant ignorée ;
6. le vrai point d'entrée (`powershell -File demarrer-backend.ps1 -Locale -Rds`) → le message, code 1 ;
7. les plans : cloud et `-Locale` → `ImposerLocale`, « Base : locale » et l'avertissement ; cloud sans option et
   PostgreSQL muet → pas d'arrêt, l'avertissement ; locale sans option et PostgreSQL muet → arrêt ; locale sans option
   et PostgreSQL répond → « Base : locale », rien d'imposé ;
8. aucune ligne des plans, ni la sortie du cas 6, ne contient le faux serveur ni le faux mot de passe.

- [ ] **Step 2 : le voir échouer**

Run : `powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Admin\AppData\Local\Temp\claude\a63641ed525559b3\1de6f78e-ef96-4dd5-bafe-a5b9d7598e49\scratchpad\tester-demarrer-backend.ps1"`
Expected : échec, `Get-BaseDesignee` inconnue.

- [ ] **Step 3 : récrire le script** selon les interfaces et le tableau ci-dessus ; commentaire de
  `demarrer-backend.cmd` : il suit `secrets.properties`, `-Locale` impose la base locale.

- [ ] **Step 4 : le voir passer**

Run : la commande du Step 2. Expected : `OK 8/8`, code 0.

Completion : la commande du Step 2.

### Task 5 : Guide, partie 19

**Files :**
- Modify : `GUIDE_FRONTEND.md` (après la ligne 984)

- [ ] **Step 1 : écrire « ## 19. Bascule vers RDS »** : les réglages `app.migration.source.*` (où, quand, jamais de
  valeur dans le guide) ; l'écran après la bascule (bandeau, règle d'état avant et après, écart signé, message sans
  base locale, tuile) ; le script (sans option, `-Locale`, `-Rds`, ce qu'il affiche) ; la procédure en six étapes et le
  retour arrière, avec qui fait quoi et les accords ; les points d'attention.

- [ ] **Step 2 : contrôler**

Run : `grep -c "^## 19. Bascule vers RDS" GUIDE_FRONTEND.md ; grep -n -i "banque\|amazonaws" GUIDE_FRONTEND.md`
Expected : `1`, puis aucune ligne.

Completion : `bash -c 'grep -q "^## 19. Bascule vers RDS" GUIDE_FRONTEND.md && ! grep -qi "banque\|amazonaws" GUIDE_FRONTEND.md'`.

## Vérification finale

- Run : `tester-srv4.sh final` (suite complète, environ 5 minutes). Expected : `BUILD SUCCESS`, aucun échec ; le test
  de lecture seule est ignoré, faute de `ESSAI_PG_URL`.
- Run (dans `frontend-bancaire`) : `npx vitest run --maxWorkers=2 --minWorkers=1`. Expected : tous les fichiers
  passent, `vocabulaire.spec.js` compris.
- Diagnostics VS Code des fichiers modifiés : aucune marque.
- Run : `grep -n -i "banque\|amazonaws"` sur les fichiers modifiés du serveur. Expected : aucune ligne.
- Relecture finale de tout le changement par moi-même (pas de sous-agent, règle de l'utilisateur), notée au registre.
