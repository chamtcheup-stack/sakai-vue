# Modèles de fraude : entraînement, activation à quatre yeux, retrait, surveillance

Conception du 2026-12-08, à valider par l'utilisateur. Sa demande : « Je veux que tu termines les 4 dernières pages
(modèles de fraudes, crédit, échéances et recouvrement, et enfin documents) ». Cette page est la n° 5 de la proposition
du 2026-11-29. Ses décisions du 2026-11-14 s'appliquent : entraîner, activer et retirer un modèle sont réservés à
l'administrateur ; l'identité de chaque action vient du jeton, jamais du corps de la requête.

## Intention

Aujourd'hui, la partie apprentissage automatique du Fraud Watcher ne se pilote que par Swagger. La page donne à
l'administrateur tout son cycle : voir si le service d'apprentissage répond et comment la banque s'en sert (règles
seules, observation, décision) ; entraîner un modèle candidat ; lire ses mesures, ses avertissements et ce qui bloque
son activation ; le faire activer par un autre administrateur (principe des quatre yeux) ; le retirer ou le rejeter
avec un motif ; surveiller la dérive des modèles actifs.

## Objectifs

- Une page **Modèles de fraude** : tuiles d'état, réglages en lecture, registre des modèles, fiche d'un modèle,
  entraînement, activation, retrait ou rejet, surveillance.
- Chaque règle du serveur se voit : statuts (candidat, actif, retiré, rejeté) ; un seul modèle actif par type, que
  l'activation d'un autre remplace ; quatre yeux ; mesures bloquantes ; minimum de données (200 opérations et 30 fraudes
  confirmées par défaut) ; motif obligatoire pour retirer ou rejeter ; bornes de la période ; service injoignable.
- Un parcours démontrable : un administrateur entraîne un détecteur d'anomalies, lit ses mesures, ne peut pas l'activer
  lui-même ; un second administrateur l'active avec un commentaire, et la page du premier change en direct ; la
  surveillance montre l'indice de stabilité ; le modèle est retiré avec un motif ; un entraînement supervisé refusé
  faute de fraudes confirmées est expliqué en français.

## Hors du périmètre

- Changer un réglage depuis le navigateur : emploi du modèle (`app.fraude.ml.active`), mode (`app.fraude.ml.mode`),
  niveaux d'alerte, quatre yeux, minimums de données. Ce sont des réglages du serveur et du service, lus au démarrage.
- Démarrer ou arrêter le service Python.
- Supprimer un modèle ; modifier son journal.
- Les notes du modèle sur chaque alerte : déjà dans la Console de fraude.
- Entraîner un modèle sur sce_db pendant la vérification : un entraînement écrit un candidat dans le registre de la base
  reliée (table `modeles_fraude`). Les essais se font sur une copie jetable ; sur sce_db, c'est l'utilisateur qui
  entraîne, depuis la page, quand il le veut.

## À ne pas faire

- Changer le serveur (Java ou Python) : ni route, ni droit, ni règle.
- Envoyer qui approuve ou qui retire : le serveur le lit dans le jeton.
- Laisser passer une saisie hors bornes : le service la refuserait avec des détails en anglais (« Requête invalide ») ;
  le navigateur vérifie les bornes avant l'envoi.
- Montrer la clé du service : la configuration lue ne la contient pas, et la page ne la demande jamais.

## Contraintes

- Droits (inchangés) : toutes les routes `/api/fraude/ml/**` et le direct `/topic/fraude/modeles` exigent
  `GERER_MODELES`, que seul l'administrateur a ; la liaison (`GET /api/fraude/connexion-ml`, direct
  `/topic/fraude/connexion-ml`) exige `CONSULTER_FRAUDE`, qu'il a aussi ; les noms des auteurs viennent de
  `GET /api/utilisateurs` (`GERER_UTILISATEURS`, administrateur), à défaut « compte n° 3 ».
- Routes (le serveur Java relaie le service Python, statut et corps compris) :
  - `GET /configuration` : `{active, mode: OBSERVATION|DECISION, url, niveauMoyen, niveauEleve}`, répond même quand le
    service Python est arrêté ;
  - `GET /sante` : `{statut, base: OK|INJOIGNABLE, modelesActifs, connexionsTempsReel, cleExigee, quatreYeux,
    versions}` ;
  - `GET /modeles`, `GET /modeles/{id}` (la fiche ajoute `caracteristiques` et `journal`) ;
  - `POST /entrainer` `{typeModele: ANOMALIE|SUPERVISE, joursHistorique: 30 à 3650, maturiteJours: 0 à 365}`, les deux
    derniers facultatifs (le service prend alors ses réglages) ; réponse : la fiche du candidat ;
  - `POST /modeles/{id}/activer` `{commentaire}` (1000 caractères au plus, facultatif) ;
  - `POST /modeles/{id}/retirer` `{motif}` (3 à 1000 caractères) : un actif devient retiré, un candidat rejeté ;
  - `GET /surveillance?jours=` (1 à 365).
- Refus : le corps est `{"erreur": "...", "problemes": [...]}`. 503 : service injoignable (le message du serveur dit
  de lancer `lancer_service.bat`) ; 422 : données insuffisantes (message du service, en français) ; 409 : « Activation
  refusée » avec la liste des problèmes, ou statut incompatible ; 404 : modèle inconnu. `ErreurApi` ne garde
  aujourd'hui que `erreur` et `champs` : elle garde aussi la liste `problemes`, pour l'afficher sous le message.
- L'entraînement répond quand il est fini ; le serveur Java abandonne après 300 secondes. Le navigateur attend
  320 secondes, pour que la réponse du serveur, succès ou refus, arrive toujours avant son propre abandon.
- Une activation n'est permise que depuis un candidat ou un retiré ; un rejeté ne revient plus.
- Mêmes briques que les pages précédentes : PrimeVue, `useFormulaire` et `Champ`, `Statut`, `Tuile`, `useDirect`,
  `resumeLiaison`, `service/format.js`, `service/libelles.js` (`typeModele` existe) ; textes au « vous » ; un état a
  toujours une icône et un libellé ; utilisable sur téléphone (grilles en `grid-cols-1` d'abord).

## Approches envisagées

1. **Retenue** : une page à part entière dans « Tableaux de bord », après Supervision, avec registre et fiche par
   l'adresse, comme Documents et Prêts. Le cycle d'un modèle (entraîné, lu, approuvé par un autre, surveillé, retiré)
   demande une liste et une fiche, et un lien que l'on peut envoyer au second administrateur.
2. Écartée : un onglet de plus dans la Supervision ; elle porte déjà la migration, le journal, les alertes techniques,
   les comptes et les connexions, et l'on perdrait l'adresse propre à un modèle.
3. Écartée : un cadre dans la Console de fraude ; le Secrétariat, qui l'utilise, n'a pas `GERER_MODELES`.

Pour les quatre yeux, mon choix : le bouton « Activer » est grisé, avec la raison, quand le service exige les quatre
yeux et que vous avez entraîné ce modèle ; le refus du serveur reste affiché s'il arrive quand même (deux onglets,
réglage changé entre-temps).

## Ce qui change au serveur

Rien.

## La page (`/modeles-fraude`)

**Tuiles** :

- Service d'apprentissage (`/sante`) : « En service » (bon) ; « Base injoignable » (sérieux) ; « Injoignable »
  (critique, avec le message du serveur). Détail : nombre de connexions en direct.
- Liaison en direct : la tuile de la Supervision (`resumeLiaison`), mise à jour par le direct.
- Détecteur d'anomalies actif, puis Modèle supervisé actif : « Modèle n° 7 », « actif depuis le … », ou « Aucun »
  (attention : les règles décident seules pour ce type). Le numéro vient de `modelesActifs` (`/sante` ou le direct),
  la date d'activation du registre.
- Emploi par la banque (`/configuration`) : « Règles seules » quand le modèle n'est pas employé ; « Observation » (le
  modèle note les opérations, seules les règles décident, ses notes sont gardées pour comparaison) ; « Décision » (la
  note finale est la plus haute des deux : le modèle peut déclencher une alerte à lui seul).
- À approuver : nombre de candidats (attention quand il y en a).

**Réglages** (lecture seule, sous les tuiles) : modèle employé (oui ou non), mode, adresse du service, niveaux d'alerte
moyen et élevé, quatre yeux exigés, clé de service exigée, versions des logiciels du service. Une phrase dit que ces
réglages se changent dans la configuration du serveur (`application.properties`) et du service (variables
d'environnement), puis au redémarrage. Service arrêté : les réglages du serveur restent affichés, ceux du service sont
« non lus ».

**Registre** (`GET /modeles`) :

- Filtres : type (tous, détecteur d'anomalies, modèle supervisé) et statut (tous, candidats, actifs, retirés,
  rejetés), dans le navigateur. Le plus récent d'abord.
- Statuts (dans `libelles.js`) : `CANDIDAT` « Candidat » (attention) ; `ACTIF` « Actif » (bon) ; `RETIRE` « Retiré »
  (neutre) ; `REJETE` « Rejeté » (neutre). Un code inconnu s'affiche tel quel.
- Colonnes : n° (lien vers la fiche), type, statut, entraîné le, par, période d'apprentissage, exemples (opérations,
  et fraudes pour un supervisé), signal (« Activation bloquée » quand `bloquant` n'est pas vide, sinon « 2
  avertissements »). Sur téléphone : une carte par modèle.
- Bouton « Entraîner un modèle ».

**Fiche** (`/modeles-fraude?modele=7`, la liste reste derrière) :

- En-tête : modèle n°, type, statut, algorithme (« Forêt d'isolement » pour `IsolationForest`, « Gradient boosting »
  pour `HistGradientBoostingClassifier`, sinon le nom reçu) ; entraîné le … par … ; période du … au … ; exemples ;
  seuils moyen et élevé (« aucun » quand le service n'en a pas trouvé).
- **Ce qui bloque l'activation** (`bloquant`), puis **Avertissements** (`avertissements`) : les phrases du service,
  telles quelles.
- **Mesures**, avec un libellé en français et la valeur en pourcentage ou en nombre :
  - détecteur d'anomalies : opérations apprises ; part des opérations qui seraient signalées au niveau moyen, puis au
    niveau élevé ; part signalée sur la période de contrôle (et sa taille) ; fraudes confirmées retrouvées (« 3 sur 4 ») ;
  - modèle supervisé : méthode de validation (phrase du service) ; exemples et fraudes de validation ; précision
    moyenne (PR-AUC), avec ce qu'obtiendrait le hasard (`tauxPositifs`) ; aire sous la courbe ROC ; au seuil moyen puis
    au seuil élevé, la part des fraudes retrouvées et la part d'alertes justes ; le tableau des quatre cas au seuil
    moyen (fraudes signalées, fausses alertes, fraudes manquées, opérations normales laissées) ; part des opérations
    normales signalées ; maturité en jours ;
  - une mesure inconnue s'affiche avec son nom ; une valeur absente vaut « — ».
- **Caractéristiques** : libellé et valeur de référence.
- **Journal** : date, action (entraînement, activation, remplacement, retrait, rejet), qui, commentaire.
- **Activation** : commentaire, date, par qui ; **Retrait** : date, par qui, motif.
- Versions des logiciels et empreinte SHA-256, repliées.
- Actions selon le statut : « Activer » (candidat ou retiré) ; « Retirer » (actif) ; « Rejeter » (candidat).

**Entraîner** (fenêtre) :

- Type : détecteur d'anomalies (apprend le comportement normal ; n'a pas besoin de fraudes confirmées) ou modèle
  supervisé (apprend des alertes décidées : fraudes confirmées et fausses alertes).
- Jours d'historique : vide au départ, et alors le service prend son propre réglage (365 jours sauf réglage
  contraire) ; sinon 30 à 3650.
- Maturité, pour le supervisé seulement : vide au départ (réglage du service, 30 jours sauf réglage contraire) ; sinon
  0 à 365 jours. Une opération sans alerte plus récente que ce délai est écartée, car une fraude peut encore y être
  découverte.
- Le corps ne porte `joursHistorique` et `maturiteJours` que s'ils sont remplis : la page n'écrase pas en silence un
  réglage du service qu'elle ne peut pas lire.
- Pendant l'entraînement : « Entraînement en cours… », la fenêtre ne se ferme pas. Réussite : la réponse est la fiche
  du nouveau candidat (`idModele`) ; elle s'ouvre et le registre se recharge. Refus pour données insuffisantes : le
  message du service dans la fenêtre.

**Activer** (fenêtre) : le candidat, ses avertissements, le modèle actif du même type qu'il remplacera (« Le modèle
n° 4, actif depuis le …, sera remplacé »), et ce que fait le mode actuel (« En observation, il notera sans décider » ou
« En décision, ses notes pourront déclencher des alertes dès maintenant ») ; commentaire facultatif. Bouton grisé, avec
sa raison, quand `bloquant` n'est pas vide, ou quand les quatre yeux sont exigés (ou inconnus, service arrêté) et que
vous l'avez entraîné : « Un autre administrateur doit l'activer : vous avez entraîné ce modèle. » Un refus du serveur
s'affiche avec ses problèmes.

**Retirer ou rejeter** (fenêtre) : motif obligatoire, 3 à 1000 caractères. Retirer : le modèle cesse de noter ; sans
autre modèle actif de ce type, les règles décident seules ; il pourra être réactivé. Rejeter : définitif.

**Surveillance** (`GET /surveillance`) : période de 7, 30 ou 90 jours (30 au départ). Pour chaque modèle actif :
opérations notées ; indice de stabilité et sa lecture (« Stable » bon, « Dérive modérée » attention, « Dérive
importante » critique) ; part d'alertes observée et attendue ; en production, fraudes confirmées, fausses alertes et
part d'alertes justes. Moins de 50 opérations notées : la phrase du service. Aucun modèle actif : « Aucun modèle actif :
rien à surveiller. »

**Direct** : `/topic/fraude/modeles` (entraînement commencé, fini ou échoué ; activation ; retrait) met à jour les
tuiles des modèles actifs (`modelesActifs` de l'évènement), recharge le registre et la fiche ouverte quand elle est
concernée ; un entraînement lancé ailleurs s'annonce (« Un entraînement est en cours : détecteur d'anomalies »).
`/topic/fraude/connexion-ml` met à jour la tuile de liaison. Après une coupure, tout est relu.

**Service injoignable** : un message (celui du serveur) et « Réessayer » ; les tuiles disent « Injoignable », les
réglages du serveur restent lisibles, les boutons d'action sont grisés.

## Navigation

- « Modèles de fraude » dans « Tableaux de bord », après « Supervision » ; droit `GERER_MODELES` ; icône au choix du
  constructeur.
- Page d'accueil inchangée : l'administrateur arrive toujours sur la Supervision.

## Laissé au constructeur

La mise en page exacte, les libellés secondaires, le découpage en composants, la présentation des mesures (liste,
grille ou tableau), l'icône du menu, la taille des pages du registre.

## Vérification

- Vitest : tuiles et réglages (service en marche, base injoignable, service arrêté) ; registre et filtres ; fiche des
  deux types (mesures, seuil absent, mesure inconnue, bloquants, journal, noms et repli « compte n° ») ;
  entraînement (bornes, champs vides non envoyés, délai de 320 secondes, refus pour données insuffisantes, ouverture
  du candidat) ; activation
  (quatre yeux, bloquant, remplacement annoncé, refus 409 avec ses problèmes) ; retrait et rejet (motif de 3 à 1000
  caractères) ; surveillance (période, moins de 50 notes, aucun actif, niveaux de dérive) ; direct et reprise ;
  `ErreurApi` qui garde `problemes` ; menu et accès (seul l'administrateur).
- eslint, prettier, construction sans avertissement.
- Parcours dans Edge, bureau et téléphone, sur une copie jetable de la base, le service Python lancé sur cette copie,
  avec deux administrateurs d'essai créés dans la copie :
  - le premier entraîne un détecteur d'anomalies, lit ses mesures, voit « Activer » grisé (quatre yeux) ;
  - le second l'active avec un commentaire ; la page du premier change sans rechargement ;
  - la surveillance montre d'abord « pas assez d'opérations notées », puis l'indice de stabilité après au moins 50
    opérations passées au guichet de la copie (par l'API, avec un compte Finances d'essai) ;
  - un entraînement supervisé est refusé faute de fraudes confirmées, avec le message du service ;
  - le second retire le modèle avec un motif ; un autre candidat est rejeté ;
  - le service arrêté, la page le dit et garde les réglages du serveur ;
  - les autres rôles ne voient pas la page (menu, adresse tapée).
- `GUIDE_FRONTEND.md` : la page dans le tableau des pages et des fichiers, et une partie « Modèles de fraude ».
