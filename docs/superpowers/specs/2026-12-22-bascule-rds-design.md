# Étape 6 de la migration : l'application bascule sur RDS — conception

Date : 2026-12-22. Taille : un projet (serveur, site, script de démarrage, procédure de bascule).

Décisions de l'utilisateur, dans ses mots :
- « oui, je valide les outils PostgreSQL » : la copie passe par pg_dump et pg_restore ;
- « oui, garde l'écart et prépare la conception de l'étape 6 » : la ligne de journal_connexions qui manque sur RDS
  reste manquante jusqu'à la bascule ;
- « oui, continue à vérifier avec la règle adaptée » : après la bascule, l'écran continue de vérifier ;
- « oui, garde une deuxième connexion vers la base locale » : c'est ainsi que l'écran obtient les chiffres de la base
  locale.

Tout le reste de ce document est une proposition, avec sa raison.

## Pourquoi

Les étapes 1 à 5 sont faites (22/12) : sce_db est copiée sur RDS (PostgreSQL 18.3, 2563 lignes), et « Vérifier
maintenant » ne montre qu'un écart : une connexion faite en local après la sauvegarde.

L'étape 6 fait tourner l'application sur RDS. Or l'écran « Migration vers le cloud » compte aujourd'hui les lignes de
la base de l'application et celles de la base cloud (`ComparateurService`). Une fois l'application sur RDS :
- il comparerait RDS à lui-même : 100 % quoi qu'il arrive, ce qui ne prouve rien ;
- chaque ligne ajoutée sur RDS (une connexion, une opération) passerait en erreur avec la règle actuelle
  (`MigrationService.determinerEtat` : « plus de lignes dans le cloud » vaut ERREUR).

But, pour la soutenance de mars 2027 : montrer l'application qui tourne sur RDS, avec un écran de migration qui
compare en direct deux vraies bases, à 100 %, sans fausse alerte.

## Objectifs, non-objectifs, anti-objectifs

Objectifs :
1. Après la bascule, « Vérifier maintenant » et « Comparer les deux bases » comptent en direct les lignes de la base
   locale, figée, lue par une deuxième connexion en lecture seule, et celles de RDS, avec la règle adaptée.
2. Avant la bascule, rien ne change sans les nouveaux réglages ; avec eux, les résultats sont ceux d'aujourd'hui.
3. RDS n'est jamais comparé à lui-même.
4. La bascule tient en un changement de configuration, que le serveur soit lancé par le script ou par l'éditeur ; le
   retour arrière est le changement inverse.
5. Le Fraud Watcher bascule en même temps que le serveur.
6. Après la bascule, un parcours complet du site sur RDS.

Non-objectifs :
- le contrôle ligne par ligne et la photo des comptages (écartés, voir Approches) ;
- une synchronisation entre la base locale et RDS après la bascule : la base locale reste figée ;
- un changement de schéma ou une nouvelle migration Flyway ;
- la vérification du certificat de RDS (`sslmode=verify-full`) : possible plus tard ;
- des scripts qui basculent tout seuls : la bascule se fait une fois, étape par étape, avec accord.

Anti-objectifs (échec, même si tout marche) :
- un faux 100 % : RDS comparé à lui-même, ou une table « terminée » alors que des lignes de la base locale manquent
  sur RDS ;
- une écriture dans la base locale par le comparateur ;
- une ligne ajoutée sur RDS après la bascule signalée comme une erreur ;
- l'application qui tourne en silence sur la base locale figée après la bascule ;
- l'adresse de RDS ou un mot de passe dans une sortie, dans un fichier suivi par Git ou dans ce document ;
- pendant les vérifications du code : un appel à AWS, ou une connexion à sce_db locale ou à RDS.

## Contraintes

- Les contrôleurs passent par les services : `DashboardController` ne change pas ; ses réponses gagnent des champs.
- `secrets.properties` et `fraude-ml\config_locale.bat` ne changent qu'avec l'accord de l'utilisateur, par programme,
  sans afficher une valeur. Pas de copie de sauvegarde sous un autre nom : le `.gitignore` ne protège que les noms
  exacts.
- Aucune migration appliquée à sce_db locale. Seule l'application la lit, pour compter.
- Tout script psql ou pg_restore refuse une cible locale (localhost, 127.0.0.1, ::1).
- Vérifications avec les faux fournisseurs (`app.rag.provider=essai`, `app.ocr.provider=essai`), sur H2 ou sur un
  PostgreSQL jetable.
- Toute marque VS Code compte, avertissements compris ; ESLint et Prettier propres.
- La SCE n'est jamais appelée « banque ».
- Aucune donnée créée pendant le parcours sans l'accord de l'utilisateur.

## Approches

Ce que l'écran dit après la bascule :

| | Approche | Raison |
|---|---|---|
| **Retenue** | A. Continuer à vérifier, avec une règle adaptée | l'écran reste une vraie vérification, avec le comptage du référentiel (#1, #2, #6, #7) |
| Écartée | B. Figer l'écran sur la vérification faite à la bascule | presque sans code, mais l'écran ne vérifie plus rien |
| Écartée | C. Contrôle ligne par ligne, par clé primaire | le plus précis, mais plus de code, et la méthode s'écarte du comptage du référentiel |

Où l'écran prend les chiffres de la base locale :

| | Approche | Raison |
|---|---|---|
| **Retenue** | 1. Une deuxième connexion, en lecture seule, vers sce_db locale ; l'application repère seule la bascule | deux vraies bases comparées en direct ; un oubli (le Fraud Watcher resté sur la base locale, qui y écrit) fait passer la table en erreur. Prix : PostgreSQL local reste démarré pour vérifier |
| Écartée | 2. Une photo des comptages prise à la bascule | plus besoin de PostgreSQL local, mais RDS est comparé à des chiffres notés à un instant, la bascule compte une étape de plus, et une écriture dans la base figée passe inaperçue |
| Écartée | 3. Un interrupteur « bascule faite », réglé à la main | un oubli donne un faux 100 % ou une erreur à chaque connexion |

## Ce que l'administrateur voit

Après la bascule (Supervision › Migration ; chiffres pour l'exemple) :

```
Migration vers le cloud                        [Comparer les deux bases] [Vérifier maintenant]
Dernière vérification le 23/12/2026 à 10:15.

(i) L'application tourne sur la base cloud depuis la bascule. La base locale, figée, sert de
    référence : une table est à jour si le cloud a au moins toutes ses lignes.

24 table(s) sur 24 à jour                  24 terminée(s) · 0 en cours · 0 en erreur
[██████████████████████████████████████████████████████████████████████████████]

Table               État      Lignes en local  Lignes dans le cloud  Écart  Détail
clients             Terminée              180                   180      0  Migration terminée : 180 ligne(s) des deux côtés
journal_connexions  Terminée               29                    31     +2  Migration terminée : 29 ligne(s) copiée(s), + 2 ajoutée(s) depuis la bascule
```

Après la bascule, sans les réglages de la base locale, les deux boutons sont grisés :

```
(i) L'application tourne sur la base cloud, mais la base locale n'est pas renseignée : la vérification
    et la comparaison sont impossibles. Les réglages app.migration.source.* se renseignent dans
    secrets.properties, sur le serveur.
```

Avant la bascule, l'écran ne change pas, sauf la colonne Écart (voir Règles).

## Règles

### Réglages

`application.properties`, après `app.migration.cloud.*` :

```properties
# Base locale, source de la migration, lue en lecture seule par le comparateur.
# Vide = la base de l'application (avant la bascule). Valeurs dans secrets.properties.
app.migration.source.url=${SOURCE_DB_URL:}
app.migration.source.utilisateur=${SOURCE_DB_USER:}
app.migration.source.mot-de-passe=${SOURCE_DB_PASSWORD:}
```

- `secrets.exemple.properties` (le modèle publiable) : les trois clés, vides, avec une ligne d'explication.
- `secrets.properties` : les trois lignes de la base locale (`jdbc:postgresql://localhost:5432/sce_db`, `postgres`, et
  le mot de passe de la ligne 6, copié par programme). Elles sont ajoutées **avant** la bascule, sur accord, pour
  essayer la deuxième connexion pendant que tout tourne encore en local.
- Tests sur H2 (`ApplicationSurH2`) : les trois réglages vides.

### Quelle base est « locale »

- Réglages `app.migration.source.*` remplis : une connexion à part, ouverte le temps d'une comparaison puis refermée,
  comme la base cloud aujourd'hui, avec les mêmes délais (connexion 10 s, identification 15 s, lecture 120 s). Elle est
  en lecture seule : sur PostgreSQL, la session elle-même refuse toute écriture (par exemple avec les propriétés du
  pilote `readOnly=true` et `readOnlyMode=always`).
- Réglages vides : la base de l'application, comme aujourd'hui.
- La liste des tables comparées (quand `app.migration.tables` est vide) vient de la base locale ainsi choisie. Les
  exclusions ne changent pas (`journal_operations`, `alertes_dashboard`, `flyway_schema_history`).

### Repérer la bascule

L'application est « après la bascule » quand la base cloud est configurée et que sa propre base est la base cloud :
- sa propre base : la valeur effective de `spring.datasource.url` (variables d'environnement comprises) ;
- même base : pour `jdbc:postgresql:`, même serveur (sans tenir compte des majuscules), même port (5432 s'il manque) et
  même nom de base ; les paramètres après « ? » ne comptent pas. Pour un autre pilote (H2 dans les tests) : la même
  adresse jusqu'au premier « ; » ou « ? ».

Limite : les deux réglages doivent nommer le serveur de la même façon. C'est le cas : les adresses des lignes 13 et 18
de `secrets.properties` sont identiques.

### État d'une table

| Situation | Avant la bascule (inchangé) | Après la bascule |
|---|---|---|
| Table absente de la base locale | ERREUR « Table absente de la base locale » | pareil |
| Table absente du cloud | ERREUR « Table absente de la base cloud » | pareil |
| Autant de lignes | TERMINE « Migration terminée : N ligne(s) des deux côtés » | pareil |
| Moins de lignes dans le cloud | EN_COURS « X ligne(s) sur Y copiée(s) dans le cloud » | ERREUR « M ligne(s) de moins que la base locale (X sur Y) : copie incomplète, ou suppression faite sur RDS depuis la bascule » |
| Plus de lignes dans le cloud | ERREUR « Plus de lignes dans le cloud (X) que dans la base locale (Y) » | TERMINE « Migration terminée : Y ligne(s) copiée(s), + M ajoutée(s) depuis la bascule » |

Le reste ne change pas : une ligne de journal par table et par vérification (le message dit quelle règle a joué), une
alerte pour chaque table en erreur, les chiffres #1 et #2.

### Base locale absente ou injoignable

- Après la bascule, sans réglages `app.migration.source.*`, rien n'est compté :
  - « Vérifier maintenant » est refusé, sans inscription au journal (comme « base cloud non configurée » aujourd'hui),
    avec le message : « L'application tourne sur la base cloud : renseignez la base locale (app.migration.source.url,
    app.migration.source.utilisateur et app.migration.source.mot-de-passe) dans secrets.properties pour vérifier la
    migration. » ;
  - « Comparer les deux bases » renvoie le même message dans son champ « erreur ».
- Base locale injoignable (PostgreSQL local arrêté, mot de passe faux) : « Base locale injoignable : » suivi de la
  cause. Comme pour la base cloud aujourd'hui, l'échec est inscrit au journal, avec un nouveau type `CONNEXION_SOURCE`
  (libellé « Connexion à la base locale »), et signalé par une alerte de migration, référence `base-locale`.
- Base cloud injoignable : inchangé (`CONNEXION_CLOUD`, référence `base-cloud`).

### Écran et tuile

- `GET /api/dashboard/migration` gagne deux champs : `apresBascule` et `sourceConfiguree`. Ils décrivent la
  configuration du moment, même si la dernière vérification date d'avant la bascule.
- Après la bascule : le bandeau d'information du croquis. Sans base locale : le message du croquis, boutons grisés.
- Colonne Écart : cloud moins local, avec son signe : « +2 » (2 lignes de plus dans le cloud), « -3 » (3 lignes
  manquent dans le cloud), « 0 » ; « — » pour une table absente d'un côté. Avant comme après la bascule. Aujourd'hui,
  l'écart de journal_connexions s'affiche « 1 » ; il s'affichera « -1 ».
- Section « Comparaison », après la bascule : une phrase en tête, « Après la bascule, des lignes en plus dans le cloud
  sont normales : ce sont les opérations faites depuis. »
- Tuile « Avancement de la migration » (Supervision) : « Base locale non configurée » (niveau info) après la bascule
  sans base locale ; sinon, inchangée.
- Onglet « Journal des opérations » : le libellé du type `CONNEXION_SOURCE`.

## Script de démarrage

`demarrer-backend.cmd` impose aujourd'hui la base locale par des variables d'environnement, qui l'emportent sur
`secrets.properties`. Après la bascule, un simple double-clic ferait donc tourner l'application, en silence, sur la base
figée. Nouveau comportement :

- Sans option : le script suit `secrets.properties` sans rien imposer, comme un lancement depuis l'éditeur. Avant la
  bascule, le fichier désigne la base locale ; après, RDS.
- `-Locale` : impose la base locale pour cette fenêtre (le comportement actuel sans option : localhost, postgres, mot
  de passe de la première ligne `spring.datasource.password`). Si le fichier désigne la base cloud, le script prévient :
  la base locale est figée depuis la bascule, et ce qui sera saisi ici n'ira pas sur RDS.
- `-Rds` : toujours accepté, comme sans option.
- Le script affiche « Base : locale » ou « Base : cloud (réglages de secrets.properties) », jamais l'adresse de RDS.
- Le fichier désigne la base cloud quand sa dernière ligne `spring.datasource.url` active (non commentée) n'est pas
  locale. Dans ce cas, si PostgreSQL local ne répond pas, le script prévient sans s'arrêter : la vérification de la
  migration sera impossible.
- L'en-tête du script est récrit (il dit encore que le fichier désigne RDS).

## Fraud Watcher

Le service Python lit et écrit dans la base (`modeles_fraude`, `journal_modeles_fraude`, `scores_fraude_ml`) : il
bascule avec le serveur.

- À la bascule, dans `fraude-ml\config_locale.bat`, seules les trois lignes `DB_URL`, `DB_USER` et `DB_PASSWORD`
  changent : elles reçoivent les valeurs de RDS, copiées par programme depuis `app.migration.cloud.*` de
  `secrets.properties`. Le reste du fichier reste identique octet pour octet (vérifié).
- Un mot de passe qui contient un caractère spécial pour cmd (`%`, `^`, `&`, `|`, `<`, `>`, `"`) est écrit sous une
  forme que cmd relit telle quelle ; c'est vérifié sans l'afficher.
- Retour arrière : les trois mêmes lignes, avec les valeurs locales (localhost, postgres, mot de passe de la ligne 6).
- Chiffrement : psycopg négocie TLS par défaut (`sslmode=prefer`), ce que RDS accepte.

## Procédure de bascule

Plus tard, à la demande de l'utilisateur.

Préalable :
- le code de l'étape 6 est fait et vérifié, et le serveur tourne en local avec ce code ;
- les trois lignes `app.migration.source.*` sont dans `secrets.properties` (sur accord), et « Vérifier maintenant »
  donne le même résultat qu'avant (journal_connexions : -1).

Étapes :
1. **Lui** : arrêter le serveur Spring et le Fraud Watcher (Ctrl+C dans leurs fenêtres). Plus rien n'écrit dans sce_db
   locale.
2. **Lui** : dernière sauvegarde par pg_dump. Je donne la commande ; le fichier va dans Documents, hors du dépôt, et
   jamais sur une clé USB.
3. **Moi, sur accord explicite** (cette étape efface la copie actuelle sur RDS) : contrôle de la sauvegarde
   (`pg_restore --list`), suppression puis recréation de sce_db sur RDS (template0, UTF8, en_US.UTF-8), chargement par
   `pg_restore --no-owner --no-privileges --single-transaction --exit-on-error`, ANALYZE, comptage des tables de RDS.
   Le script refuse une cible locale et masque l'adresse dans ses sorties. Si le chargement échoue, sce_db reste vide
   sur RDS, rien n'est basculé, et on recommence.
4. **Moi, sur accord** (ou lui, à la main) : décommenter les lignes 13 à 15 de `secrets.properties` (l'application sur
   RDS) et passer les trois lignes de `config_locale.bat` sur RDS. Contrôle : le reste des deux fichiers est inchangé.
5. **Lui** : redémarrer le serveur (`demarrer-backend.cmd`, sans option) et le Fraud Watcher (`lancer_service.bat`).
   Attendu dans le journal du serveur : Flyway « à jour, aucune migration » (un avertissement sur PostgreSQL 18 est
   possible), puis « Started DemoApplication ». Ensuite : connexion, Supervision › Migration, le bandeau
   « L'application tourne sur la base cloud » ; après « Vérifier maintenant », 24 tables sur 24 terminées,
   journal_connexions « + 1 » (sa connexion), peut-être audit_logs « + N ».
6. **Parcours complet du site sur RDS** : chaque page, pour chaque rôle, en lecture seule (aucune création sans son
   accord). Il se connecte lui-même aux comptes dont lui seul a le mot de passe. Sorties masquées, temps de chargement
   notés, tuile du Fraud Watcher « connecté ».

Retour arrière, si besoin : arrêter les deux services, recommenter les lignes 13 à 15, remettre les valeurs locales dans
`config_locale.bat`, redémarrer. On retrouve la base locale telle qu'au moment de la bascule ; ce qui a été saisi sur
RDS depuis n'existe que sur RDS (l'écran le montre : « Plus de lignes dans le cloud »).

Après la bascule :
- la base locale reste figée, et PostgreSQL local reste démarré pour la vérification ; `-Locale` ne sert qu'au retour
  arrière ;
- si l'adresse IP de l'utilisateur change, la règle « Mon IP » du groupe de sécurité de RDS est à refaire ;
- arrêter RDS après la soutenance (coûts) reste sa décision.

## Points d'attention

- **Lenteur** : chaque requête vers RDS fait l'aller-retour jusqu'en Irlande. Les pages qui font plusieurs requêtes
  seront plus lentes ; le parcours mesure de combien.
- **Flyway et PostgreSQL 18** : Flyway peut prévenir que PostgreSQL 18 est plus récent que les versions qu'il a
  testées. C'est un avertissement, pas une erreur, et il n'y a aucune migration à appliquer (le code s'arrête à V8, que
  RDS a déjà).
- **Proxy du fournisseur d'accès** : s'il coupe les connexions restées inactives, des erreurs « connection reset »
  apparaîtront ; le parcours les guette.
- **Certificat de RDS** : la connexion est chiffrée, mais le certificat de RDS n'est pas contrôlé.
  `sslmode=verify-full`, avec le certificat racine d'AWS, pourra être ajouté plus tard.
- **Messages « injoignable »** : ils reprennent le texte du pilote, qui peut contenir l'adresse du serveur (déjà le cas
  aujourd'hui ; écran et journal réservés à l'administrateur).
- **Suppressions après la bascule** : supprimer quelque chose sur RDS (un texte de l'assistant emporte ses passages,
  par exemple) fait passer la table en erreur ; le message nomme les deux causes possibles.
- **Limite du comptage** : 5 lignes ajoutées et 2 supprimées s'affichent « + 3 ». C'est le prix du comptage ; le
  contrôle ligne par ligne a été écarté.

## Vérification

- JUnit, chaque test vu en échec avant de passer :
  - les deux règles de l'état d'une table, chaque cas (tables vides et absentes comprises) ;
  - le repérage de la bascule : mêmes adresses aux paramètres près, majuscules, port absent, autre base, autre
    serveur, base cloud vide, adresse H2 ;
  - le comparateur sur H2, avec trois bases en mémoire (application, locale, cloud) : comptage et liste des tables pris
    dans la base locale ; après la bascule sans base locale, le message, sans rien compter ; base locale injoignable,
    « Base locale injoignable » ;
  - la vérification : type `CONNEXION_SOURCE` et alerte `base-locale` ; les deux champs de la vue d'ensemble.
- Lecture seule : contrôlée sur un PostgreSQL jetable ; une écriture par la connexion locale est refusée.
- Vitest : bandeau, message sans base locale et boutons grisés, écart signé (+2, -3, 0, —), phrase de la comparaison,
  tuile, libellé du journal.
- Script de démarrage : ses fonctions chargées sans lancer le serveur, sur un faux `secrets.properties` (avant la
  bascule, après la bascule, `-Locale`).
- Suites complètes (Maven, Vitest), ESLint, Prettier, aucune marque VS Code.
- Pendant toutes ces vérifications : aucun appel à AWS, aucune connexion à sce_db locale ni à RDS.
- `GUIDE_FRONTEND.md`, nouvelle partie 19 « Bascule vers RDS » : les réglages, l'écran après la bascule, la procédure et
  le retour arrière.

## Laissé à l'exécutant

Les noms internes ; le phrasé exact des messages, dans le sens donné ici ; la mise en page du bandeau ; la façon de dire
quelle base a échoué dans le résultat de la comparaison ; la façon d'imposer la lecture seule, pourvu qu'une écriture
soit refusée sur PostgreSQL ; l'organisation interne du script de démarrage.
