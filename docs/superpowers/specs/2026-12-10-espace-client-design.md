# Espace client : comptes, relevés, virement, crédit et documents du client

Conception du 2026-12-10, à valider par l'utilisateur. Sa demande : « Le projet a-t-il besoin de l'espace client pour
mieux présenter ses fonctionnalités ? Si oui implémente le ». Ses réponses : « 1 tout ce que le serveur permet » (le
contenu), puis « Je choisis A » (même site, même cadre, avec un menu propre au client). Livraison en deux étapes.

## Intention

Le serveur gère les clients depuis le début : connexion, comptes, relevés, virement, demandes de prêt, prêts,
échéances, documents, mot de passe. Mais le site ne s'ouvre qu'au personnel depuis le 2026-11-28 : la moitié du métier
ne se voit pas. L'espace client la montre, et rend possibles des parcours complets en démonstration :

- le client fait un virement, et le Fraud Watcher analyse l'opération (le virement d'un client passe par
  `CompteService.effectuerVirement`, algorithme #38, comme les autres) ;
- il dépose une demande de prêt, les Engagements la décident, puis il voit son prêt, son échéancier et le compte
  crédité ;
- il dépose une pièce, le Secrétariat la vérifie, et il voit le résultat (validée, ou rejetée avec le motif).

## Objectifs

- Connexion : la page propose deux espaces, « Client » et « Personnel de la banque ».
- Étape 1 : l'accueil du client (soldes, dernières opérations), « Mes comptes » avec le relevé imprimable, le virement
  (mot de passe redemandé), et « Mon compte » (sa fiche en lecture, le changement du mot de passe).
- Étape 2 : « Mes demandes de prêt » (catalogue des produits, dépôt, annulation), « Mes prêts » (échéancier) et « Mes
  documents » (dépôt, suivi, aperçu) ; l'accueil gagne un résumé du crédit et des documents.
- Chaque refus du serveur s'affiche sous le champ concerné, ou en message quand il n'a pas de champ.
- Le personnel ne voit aucun changement, sauf le choix de l'espace sur la page de connexion.

## Hors du périmètre

- Ce que le serveur réserve au personnel : s'inscrire en ligne, ouvrir, bloquer ou fermer un compte, modifier sa fiche,
  payer une échéance, lire l'éligibilité d'une demande, les garanties ou les relances d'un prêt, déposer des documents
  par lot, choisir les « champs à trouver », lire la lecture automatique de ses documents.
- Bénéficiaires enregistrés, plafonds, virements programmés, notifications, temps réel pour le client.
- Toute modification du serveur ; toute donnée créée dans sce_db.
- Un cadre à part pour le client (approche B) ou une application séparée (C).

## À ne pas faire

- Montrer à un client quoi que ce soit d'un autre client. Le site n'envoie jamais `idClient` pour un client : il s'en
  remet au cloisonnement du serveur.
- Montrer le titulaire ou le solde du compte destinataire d'un virement (décision R1).
- Écrire quoi que ce soit dans le navigateur : la session reste en mémoire, et F5 déconnecte (choix validé).
- Renvoyer un virement sans un nouveau clic sur « Confirmer le virement », que ce soit après une erreur, une coupure ou
  une session expirée.
- Changer le comportement des pages du personnel.
- Modifier `FichePret.vue`, `FormulaireGarantie.vue` et `libelles.js` : l'utilisateur ne les a pas encore commités.

## Contraintes

**Routes ouvertes au client** (`SecurityConfig`) :

- `GET /api/moi` et `POST /api/moi/mot-de-passe` ;
- `GET /api/clients` et `/api/clients/{id}` (sa fiche seulement) ;
- `GET /api/comptes`, `/api/comptes/{id}` et `/api/comptes/{id}/releve`, puis `POST /api/comptes/virements` ;
- `GET /api/transactions` et `/api/transactions/{id}` ;
- `GET` et `POST /api/demandes-pret`, `GET /api/demandes-pret/{id}` et `POST /api/demandes-pret/{id}/annuler` ;
- `GET /api/prets`, `/api/prets/{id}` et `/api/echeances/pret/{id}` ;
- `GET /api/produits-pret` et `/api/produits-pret/{id}` ;
- `POST /api/documents/upload`, `GET /api/documents`, `/api/documents/{id}` et `/api/documents/{id}/fichier`.

Tout le reste répond 403 à un client, notamment l'éligibilité, les garanties, les relances, `POST /api/documents/lot`
et `GET /api/sce/presentation`.

**Profil d'un client** (`GET /api/moi`) :

- `type: 'CLIENT'`, `role: 'ROLE_CLIENT'`, `actionsDashboard: []` ;
- `client` : sa fiche (`ClientDTO`), avec le nom, l'adresse e-mail, le téléphone, l'adresse, la ville, la date
  d'inscription, les revenus et charges déclarés, l'agence et le conseiller.

Conséquence : `peut()` répond non à toute permission. Les pages du client ne peuvent donc pas s'ouvrir par des
permissions. Aujourd'hui, la page « La SCE » (droits vides) s'ouvrirait à un client, et le serveur la lui refuserait.

**Cloisonnement.** Le serveur filtre les listes d'un client, quel que soit le filtre `idClient` envoyé. La ressource
d'un autre client répond 404.

**Virement.**

- Corps : `{idCompteSource, numeroCompteDestination, montant, motDePasse}`. Le serveur retire les espaces du numéro et
  le met en majuscules.
- Contrôles, dans l'ordre du serveur :

  | Contrôle | Champ | Message |
  |---|---|---|
  | Compte à débiter absent | `idCompteSource` | « Le compte à débiter est obligatoire. » |
  | Numéro vide | `numeroCompteDestination` | « Le numéro du compte destinataire est obligatoire. » |
  | Montant nul ou négatif | `montant` | « Le montant du virement doit être supérieur à 0. » |
  | Mot de passe vide | `motDePasse` | « Le mot de passe est obligatoire pour confirmer. » |
  | Mot de passe faux | `motDePasse` | « Le mot de passe est incorrect. » |
  | 5 mots de passe faux | — | 429 pendant 15 minutes |
  | Compte source d'un autre client | — | 404 |
  | Numéro inconnu (révélé après le mot de passe seulement) | `numeroCompteDestination` | « Aucun compte ne porte ce numéro. » |
  | Même compte | `numeroCompteDestination` | « Le compte destinataire doit être différent du compte débité. » |
  | Destinataire non actif | `numeroCompteDestination` | « Ce compte ne peut pas recevoir de virement. » |
  | Compte source non actif | — | « Le compte … est BLOQUE : aucune opération n'est possible. » |
  | Solde insuffisant | `montant` | « Fonds insuffisants : solde de … pour une opération de …. » |

- Réponse 201 : `{idTransaction, date, montant, idCompteSource, numeroCompteSource, soldeCompteSource,
  numeroCompteDestination}`.

**Mot de passe.**

- Changement : `{motDePasseActuel, nouveauMotDePasse}`, réponse 204. Le nouveau compte 8 caractères au moins, avec une
  lettre et un chiffre. Après 5 essais faux, 429 pendant 15 minutes.
- Mot de passe oublié : seul l'administrateur en donne un nouveau (Clients › fiche du client).

**Connexion.**

- `POST /api/auth/client/connexion` avec `{email, motDePasseSaisi}`. Déjà géré par `connecter(ESPACE_CLIENT, …)` dans
  `session.js`, avec son test.
- 401 `Identifiants invalides` ; après 5 échecs, 429 pendant 15 minutes.

**Demandes de prêt.**

- Le serveur fixe le client, la date et le statut, puis contrôle le montant et la durée, chaque erreur sur son champ
  (`montantSouhaite`, `dureeSouhaiteeMois`). Le produit est obligatoire, avec une erreur sans champ.
- Les bornes d'un produit ne sont pas contrôlées au dépôt.
- Annulation : seule une demande en attente s'annule. Pour le client, le motif est facultatif (sinon « Annulée par le
  client ») et fait 255 caractères au plus.

**Prêts.** Un prêt sans statut est en cours ; les statuts sont `ACTIF` et `REMBOURSE`.

**Documents.**

- Un client dépose un seul fichier par envoi : `POST /api/documents/upload`, en form-data avec `file`, `typeDocument`
  et `idPret`.
- Le fichier doit être une image PNG, JPEG ou TIFF, ou un PDF (contrôlé sur le contenu), de 10 Mo au plus.
- Le prêt est facultatif et doit être à lui.
- La lecture automatique tourne quand même, jusqu'à plusieurs minutes (`DELAI_LECTURE`).
- La liste et la fiche d'un client ne contiennent pas la lecture (`DocumentDTO.pourClient`). La réponse du dépôt la
  contient, mais le site ne l'affiche pas.

**Listes.** Le nombre total est dans `X-Total-Count`, et les tris sont ceux que permet le serveur (`TRIS` de chaque
service).

**Briques réutilisées.** `Champ`, `useFormulaire`, `Statut`, `format.js`, les libellés existants, `Releve`,
`Echeancier`, `ApercuFichier`, et les aides de `documents.js` et `recouvrement.js`. Les montants se saisissent comme
au guichet (entiers, `fr-FR`, unité de la devise). Les textes sont au « vous », et chaque page est utilisable sur
téléphone.

## Approches envisagées

Comment construire l'espace (choix de l'utilisateur : A) :

1. **Retenue (A)** : même site et même cadre (barre latérale et barre du haut), avec un menu propre au client et une
   connexion à deux espaces. On réutilise le cadre, les composants et les règles déjà testées (session, erreurs,
   délais d'attente) ; c'est le moins de code, et le personnel ne voit pas de changement. En contrepartie, le client a
   l'allure d'un outil de gestion plutôt que d'une appli bancaire grand public.
2. Écartée (B) : un cadre à part pour le client (navigation en haut, cartes de comptes), avec la même connexion et les
   mêmes services. Environ un tiers de travail en plus, pour une différence d'allure seulement.
3. Écartée (C) : une application séparée. Elle obligerait à dupliquer la session, les erreurs et les appels au
   serveur, et à lancer deux sites pour une démonstration.

Où vivent les fiches du client (mon choix) : des fiches propres au client, petites, qui reprennent les pièces
d'affichage existantes. Les deux formulaires `NouvelleDemande` et `AnnulationDemande` gagnent un mode client. J'écarte
la réutilisation de `FicheDemande` et `FichePret` avec des conditions : les fiches du personnel portent les décisions,
l'éligibilité, l'encaissement et les garanties, ce qui ferait courir un risque aux pages du personnel. De plus,
`FichePret.vue` n'est pas encore commité.

## Ce qui change au serveur

Rien.

## Ce qui change pour tout le site (étape 1)

1. **Plan du site** (`navigation.js`). Chaque page appartient à un espace : « personnel » ou « client ».
   - Les pages du personnel ne changent pas.
   - La page « La SCE » devient une page du personnel : un client ne la voit plus.
   - Pages du client :

     | Page | Chemin | Section du menu | Icône | Étape |
     |---|---|---|---|---|
     | Accueil | `/mon-espace` | Mon espace | `pi pi-home` | 1 |
     | Mes comptes | `/mes-comptes` (`?compte=`) | Mon espace | `pi pi-wallet` | 1 |
     | Virement | `/virement` (`?compte=`) | Mon espace | `pi pi-arrow-right-arrow-left` | 1 |
     | Mes documents | `/mes-documents` (`?document=`) | Mon espace | `pi pi-file` | 2 |
     | Mes demandes de prêt | `/mes-demandes` (`?demande=`) | Mon crédit | `pi pi-inbox` | 2 |
     | Mes prêts | `/mes-prets` (`?pret=`) | Mon crédit | `pi pi-briefcase` | 2 |

2. **Garde des pages.**
   - Un client n'ouvre que les pages du client ; une adresse du personnel tapée à la main le ramène à son accueil.
   - Inversement, une page du client ramène un membre du personnel à sa page d'accueil habituelle.
   - « / » et toute adresse inconnue mènent chacun à son accueil : `/mon-espace` pour un client, la page d'accueil
     d'aujourd'hui pour le personnel.
3. **Menu.** Le client voit ses sections (« Mon espace », puis « Mon crédit » à l'étape 2). Le personnel garde son menu,
   calculé comme aujourd'hui d'après ses permissions.
4. **Connexion.**
   - **Choix de l'espace.** En haut du formulaire, deux boutons à bascule : « Client » et « Personnel de la banque ». Les
     lecteurs d'écran annoncent le choix.
   - **Présélection.** D'abord l'espace de la page demandée (`?retour=`), c'est-à-dire la page dont le chemin
     correspond à l'adresse, sans la partie `?…` : après un F5 sur une page du personnel, le choix « Personnel » est
     déjà fait. Sinon, le dernier espace utilisé dans l'onglet (`dernierEspace`). Sinon, « Client ».
   - **Changer d'espace** efface les messages et garde ce qui est saisi.
   - **Textes, selon l'espace :**

     | Texte | Client | Personnel |
     |---|---|---|
     | Bandeau | « Vos comptes, vos virements et vos prêts, au même endroit. » | inchangé |
     | Sous-titre | « Espace client : identifiez-vous avec l'adresse e-mail donnée à votre agence. » | inchangé |
     | Mot de passe oublié | « adressez-vous à votre agence. » | inchangé |

   - **Refus 401** : « Adresse e-mail ou mot de passe incorrect. Vérifiez aussi l'espace choisi : client ou personnel de
     la banque. »
   - Le commentaire « Le site ne s'ouvre pour l'instant qu'au personnel » disparaît.
5. **Mon compte** (fenêtre du menu du haut).
   - Pour un client, le cadre d'identité montre :
     - le nom, l'adresse e-mail et le téléphone ;
     - l'adresse et la ville ;
     - l'agence, le conseiller, et la date d'entrée (« Client depuis le … ») ;
     - les revenus et les charges mensuels déclarés, avec la phrase « La banque s'en sert pour étudier vos demandes de
       prêt. ».
   - Puis : « Pour corriger ces informations, adressez-vous à votre agence. »
   - Le changement du mot de passe ne change pas. Pour le personnel, rien ne change.

## Les pages du client

### Étape 1

**Accueil** (`/mon-espace`) :

- « Bonjour, {nom} ».
- **« Mes comptes ».**
  - Une carte par compte : type, numéro, solde, et statut s'il n'est pas actif. Un clic ouvre « Mes comptes » sur ce
    compte.
  - Avec plusieurs comptes non fermés de même devise : « Total de vos comptes : … ».
  - Sans compte : « Vous n'avez encore aucun compte : adressez-vous à votre agence pour en ouvrir un. »
- **« Dernières opérations ».**
  - Les 5 plus récentes, tous comptes confondus (`GET /api/transactions?taille=5&tri=dateTransaction,desc`).
  - Pour chacune : date, libellé, compte, montant signé selon le sens, et « Annulée » le cas échéant.
  - Un lien « Voir mes comptes ».
- **Raccourci** « Faire un virement » quand au moins un compte est actif.
- Chaque cadre se charge seul : une erreur dans l'un s'affiche dans ce cadre, et les autres restent visibles.

**Mes comptes** (`/mes-comptes`) :

- **La liste de ses comptes**, tous statuts : type, numéro, solde, date d'ouverture, statut.
  - Choisir un compte (ou arriver par `?compte=`) affiche son relevé avec le composant `Releve` existant (période au
    choix, impression).
  - Avec un seul compte, il est choisi d'office.
- **Selon le statut du compte choisi :**
  - bloqué : « Ce compte est bloqué : aucune opération n'est possible. Adressez-vous à votre agence. » ;
  - fermé : « Ce compte est fermé ; son historique reste consultable. » ;
  - actif : le bouton « Faire un virement depuis ce compte » (`/virement?compte={id}`).
- `?compte=` d'un compte absent de sa liste : « Compte introuvable. », et la liste s'affiche.

**Virement** (`/virement`), en trois temps :

1. **Saisie.**
   - Compte à débiter : obligatoire. On ne propose que les comptes actifs, avec leur solde. Le compte vient de
     `?compte=` s'il est actif ; s'il n'y en a qu'un, il est choisi d'office.
   - Numéro du compte destinataire : obligatoire. Des boutons « Vers un de mes comptes » remplissent le numéro d'un de
     ses autres comptes actifs.
   - Montant : obligatoire, plus grand que zéro.
   - Contrôles du site avant de continuer :
     - champs obligatoires et montant positif, avec les mêmes messages que le serveur ;
     - destinataire différent du compte débité (numéros comparés sans espaces, en majuscules) ;
     - montant au plus égal au solde affiché : « Le montant dépasse le solde de ce compte (…). ».
   - Bouton « Continuer ».
2. **Confirmation.**
   - Récapitulatif : du compte …, vers le compte …, le montant.
   - Le mot de passe (obligatoire), avec « Pour votre sécurité, votre mot de passe vous est redemandé. Après 5
     essais incorrects, les virements sont bloqués 15 minutes. ».
   - « Un virement confirmé ne peut pas être annulé depuis votre espace. »
   - Boutons « Modifier » (retour à la saisie, rien n'est perdu) et « Confirmer le virement ». Ce dernier est inactif
     pendant l'envoi : un double clic n'envoie qu'un virement.
3. **Résultat.**
   - « Virement effectué » : numéro de l'opération, date, montant, du compte … vers le compte …, et « Nouveau solde de
     votre compte : … ».
   - Boutons « Voir le relevé de ce compte » (`/mes-comptes?compte={idCompteSource}`) et « Faire un autre virement »
     (saisie vide).
   - La liste des comptes se relit.

Réponses du serveur :

| Réponse | Ce que fait la page |
|---|---|
| Erreur sur `idCompteSource`, `numeroCompteDestination` ou `montant` | Retour à la saisie, l'erreur sous son champ |
| Erreur sur `motDePasse` | La confirmation reste, l'erreur sous le mot de passe |
| 429 | Le message du serveur, sur la confirmation |
| Erreur sans champ (compte bloqué entre-temps) ou 404 | Retour à la saisie avec le message ; les comptes se relisent |

- Le mot de passe saisi est effacé après chaque envoi, qu'il réussisse ou non.
- Si aucun compte n'est actif : « Aucun de vos comptes ne peut faire de virement pour le moment. », sans formulaire.

### Étape 2

**Mes demandes de prêt** (`/mes-demandes`) :

- **La liste de ses demandes**, les plus récentes d'abord : date, produit, montant souhaité, durée, statut. Sans
  demande : « Vous n'avez encore déposé aucune demande. »
- **« Nos prêts ».**
  - Les produits (`GET /api/produits-pret`) : nom, type, taux, montants et durées possibles.
  - « Demander ce prêt » ouvre le formulaire avec ce produit choisi.
- **« Nouvelle demande »** : `NouvelleDemande` en mode client.
  - Pas de choix du client ; le corps est envoyé sans client, et le serveur prend le client connecté.
  - Champs : produit, montant, durée, objet facultatif (255 caractères au plus), avec l'aide du produit.
  - Hors des limites du produit, une remarque sans blocage : « En dehors des limites de ce produit : la banque pourra
    refuser la demande. ».
  - Réussite : la fiche de la nouvelle demande s'ouvre (« Votre demande est enregistrée : elle attend la décision de
    la banque. ») et la liste se relit.
- **Fiche d'une demande** (`?demande=`) :
  - produit, montant, durée, objet, date et statut ;
  - la décision : date et motif (« Motif du refus » ou « Motif de l'annulation ») ;
  - une demande accordée a le lien « Voir le prêt » (`/mes-prets?pret=`) ;
  - pas d'éligibilité, réservée au personnel.
- **Annuler une demande en attente** : « Annuler la demande » ouvre `AnnulationDemande` en mode client.
  - Le motif est facultatif, 255 caractères au plus, et la fenêtre rappelle que l'annulation est définitive.
  - Un refus du serveur (demande déjà décidée) s'affiche dans la fenêtre, puis la fiche se relit.

**Mes prêts** (`/mes-prets`) :

- **La liste** : numéro, produit, montant accordé, taux, durée, date d'octroi, statut.
- **Fiche** (`?pret=`) :
  - ces mêmes informations ;
  - le compte crédité, avec un lien vers son relevé dans « Mes comptes » ;
  - un résumé : déjà payé, reste dû, prochaine échéance, échéances en retard ;
  - l'échéancier (`Echeancier`, sans encaissement), avec la phrase « Les paiements sont enregistrés par la banque. ».
- Pas de garanties ni de relances : le serveur ne les ouvre pas aux clients.

**Mes documents** (`/mes-documents`) :

- **La liste**, les plus récentes d'abord : type, nom du fichier, date de dépôt, prêt concerné, statut.
  - Un document rejeté montre son motif.
  - Un document illisible (statut `ECHEC_LECTURE`) : « Le document n'a pas pu être lu : déposez une image plus
    nette. »
- **« Déposer un document »** :
  - un fichier (image PNG, JPEG, TIFF ou PDF, 10 Mo au plus, contrôlé par `verifierFichiers`) ;
  - le type : obligatoire pour le client (mon choix, alors que le serveur l'accepte vide). C'est un texte libre, avec
    en suggestion « Pièce d'identité », « Justificatif de domicile », « Bulletin de salaire », « Relevé bancaire »,
    « Avis d'imposition » et « Titre de propriété » ;
  - le prêt concerné : facultatif, parmi ses prêts.
  - Pendant l'attente : « Envoi et lecture du document… Cela peut prendre une à deux minutes. » (délai
    `DELAI_LECTURE`).
  - Réussite : « Document reçu : la banque va le vérifier. », et la liste se relit.
  - Les erreurs du serveur s'affichent sous leur champ (`file`, `idPret`).
- **Fiche** (`?document=`) : les informations, le statut, la date de vérification, le motif d'un rejet et l'aperçu du
  fichier (`ApercuFichier`).

**Compléments de l'accueil** :

- **« Mon crédit ».**
  - Le nombre de demandes en attente, avec un lien.
  - Pour chaque prêt en cours : la prochaine échéance (date, montant restant dû) et le nombre d'échéances en retard,
    signalées comme critiques.
- **« Mes documents ».** Le nombre de documents en attente de vérification (ni validés ni rejetés) et le nombre de
  rejetés, avec un lien.
- **Raccourcis** « Demander un prêt » et « Déposer un document ».

## Livraison en deux étapes

- Étape 1 : ce qui change pour tout le site, l'accueil (comptes et opérations), « Mes comptes » et « Virement ».
- Étape 2 : les demandes, les prêts, les documents et les compléments de l'accueil.
- Chaque étape est vérifiée entièrement (voir Vérification). Après l'étape 1, un court compte rendu, puis l'étape 2 suit
  sans attendre, sauf avis contraire de l'utilisateur.

## Laissé au constructeur

- La mise en page des cartes, des listes et des fiches (fenêtre, panneau ou colonne).
- Les libellés secondaires et le découpage en composants.
- La façon dont un composant partagé sait qu'il sert un client : une propriété ou la session.
- Le nom des routes et des fonctions du plan du site.

## Vérification

- **Serveur** : il ne change pas. Il n'y a pas de test à ajouter de ce côté, et il sert tel quel aux parcours.
- **Vitest**, avec les droits réels des rôles :
  - plan du site : menu du client, menus du personnel inchangés (avec « La SCE ») ;
  - garde : un client renvoyé des pages du personnel, et l'inverse ; « / » et les adresses inconnues ;
  - connexion : présélection de l'espace (`retour`, dernier espace, défaut), appel du bon espace, textes, refus 401 ;
  - « Mon compte » d'un client ;
  - accueil : soldes, total, opérations signées, cadres indépendants en cas d'erreur ;
  - « Mes comptes » : choix par l'adresse, relevé, notes bloqué et fermé, virement proposé seulement pour un compte
    actif ;
  - virement : contrôles du site, chaque réponse du serveur renvoyée à la bonne étape, 429, mot de passe effacé, un
    seul envoi au double clic, résultat et relecture des comptes ;
  - à l'étape 2 : catalogue et dépôt sans choix du client, annulation au motif facultatif, aucun appel à
    l'éligibilité ni aux garanties, dépôt d'un seul fichier, motif de rejet, aperçu, compléments de l'accueil.
  - Les tests existants des pages du personnel restent verts.
- **Outils** : eslint, prettier, et une construction sans avertissement.
- **Parcours dans Edge**, bureau et téléphone, sur une copie jetable de la base (jamais sce_db) :
  - connexion d'un client Mockaroo, accueil, relevé et impression ;
  - virement : refusé (mot de passe faux, numéro inconnu, solde insuffisant), puis réussi, avec le nouveau solde ;
  - changement du mot de passe ;
  - à l'étape 2 : demande déposée puis annulée ; seconde demande accordée par un compte d'essai des Engagements, puis
    prêt, échéancier et compte crédité vus par le client ; document déposé, rejeté par le Secrétariat, motif vu par le
    client ;
  - adresses croisées entre espaces refusées.
  - Les captures sont regardées une à une, pas seulement les contrôles automatiques.
- **`GUIDE_FRONTEND.md`** :
  - une partie 17 « Espace client » ;
  - la partie 12, pour se connecter en client lors d'une démonstration : le mot de passe de démonstration des clients
    Mockaroo, ou un nouveau mot de passe donné par l'administrateur.
