# Crédit : saisie et annulation des demandes par le Secrétariat, ajout et modification des garanties

Conception du 2026-12-08, à valider par l'utilisateur. Sa demande : « Je veux que tu termines les 4 dernières pages
(modèles de fraudes, crédit, échéances et recouvrement, et enfin documents) ». Pour le crédit (pages 6 et 7 de la
proposition du 2026-11-29), l'octroi, le refus, l'échéancier, l'encaissement, le recouvrement et les relances sont faits
depuis le 2026-12-03 ; il manque la saisie et l'annulation d'une demande, et l'écriture des garanties. Sa réponse « A »
du 2026-12-08 : le Secrétariat saisit et annule une demande au nom d'un client ; les Engagements restent seuls à
décider ; un droit nouveau est donné au Secrétariat sur le serveur.

## Intention

Les clients ne se connectent pas au site : aujourd'hui, aucune demande de prêt ne peut naître depuis le site, et le
serveur réserve le dépôt et l'annulation au client. Le Secrétariat, au guichet ou au téléphone, saisit la demande d'un
client, et l'annule quand le client la retire ; les Engagements la décident comme avant. Les garanties d'un prêt,
seulement lues aujourd'hui, sont enregistrées et corrigées par les Engagements, qui gèrent les prêts.

## Objectifs

- Demandes de prêt : « Nouvelle demande » et, sur une demande en attente, « Annuler la demande », pour le Secrétariat.
- Prêts et échéances : dans la fiche d'un prêt en cours, « Ajouter une garantie » et « Modifier » sur chaque garantie,
  pour les Engagements.
- Chaque règle du serveur se voit : produit obligatoire ; montant positif ; durée de 1 à 360 mois ; client avec une
  adresse e-mail valide ; seule une demande en attente s'annule ; motif obligatoire quand la banque annule ; contrôles
  des garanties.
- Un parcours démontrable : le Secrétariat ouvre la fiche d'un client, suit « Ses demandes de prêt », saisit une
  demande ; les Engagements la voient, lisent l'éligibilité, accordent le prêt, puis lui ajoutent une garantie et en
  corrigent la valeur ; le Secrétariat saisit une seconde demande et l'annule avec un motif, qui s'affiche ensuite.

## Hors du périmètre

- Le dépôt par le client lui-même (les clients ne se connectent pas au site).
- Modifier une demande (aucune route), choisir sa date (le serveur l'accepte du personnel ; la page laisse la date du
  jour).
- Supprimer une garantie (aucun bouton supprimer sur le site ; la route `DELETE` existante reste telle quelle) ; changer
  le prêt d'une garantie ; la mainlevée des garanties d'un prêt remboursé.
- Créer des données dans sce_db.

## À ne pas faire

- Donner au Secrétariat un droit de décision (accorder, refuser) ou de gestion des prêts.
- Donner la saisie aux Engagements ou à l'administrateur : qui saisit ne décide pas, et l'administrateur lit les pages
  métier sans agir (décision du 2026-12-03).
- Changer le chemin du client : il garde le dépôt et l'annulation de ses propres demandes, motif facultatif.

## Contraintes

- Droits aujourd'hui (`SecurityConfig`) : `POST /api/demandes-pret` et `POST /api/demandes-pret/*/annuler` exigent
  `ROLE_CLIENT` ; lire les demandes et leur éligibilité, `CONSULTER_DEMANDES` ; lire les produits,
  `CONSULTER_PRODUITS` (la présentation publique des produits ne donne pas leur numéro) ; lire les garanties,
  `CONSULTER_PRETS` ; les écrire, `GERER_PRETS` (Engagements).
- Le service accepte déjà le personnel : `deposerDemande` prend le client du corps et met la date du jour ; `annuler`
  met « Annulée par la banque » quand le motif manque. Les contrôles de dépôt (#33) renvoient chaque erreur avec son
  champ : `montantSouhaite` (« Le montant doit être positif »), `dureeSouhaiteeMois` (« Durée invalide (entre 1 et 360
  mois) »), `client` (client inconnu, ou sans adresse e-mail valide). Un produit absent ou inconnu donne une erreur
  sans champ.
- Les bornes d'un produit (montant et durée minimum et maximum) ne sont pas vérifiées par le serveur au dépôt : la page
  les montre comme aide, sans bloquer.
- Colonnes de 255 caractères : objet de la demande (`motif`), motif de décision (`motif_decision`), type et description
  d'une garantie. Aujourd'hui, un texte plus long finit en erreur 500.
- `PUT /api/garanties/{id}` remplace toute la garantie, prêt compris. `POST` et `PUT` rendent l'entité ; la page ne s'en
  sert pas et relit `GET /api/garanties/pret/{id}`.
- `MatriceDroitsIntegrationTest` échoue sur toute route non classée ; ici, aucune route nouvelle, un droit nouveau sur
  deux routes existantes.
- Mêmes briques que les pages précédentes : `ChoixClient`, `Champ`, `useFormulaire`, `InputNumber`, `DatePicker` avec
  `:manual-input="false"` et la date du jour pour maximum ; textes au « vous » ; utilisable sur téléphone.

## Approches envisagées

Qui saisit et annule (choix de l'utilisateur : A) :

1. **Retenue (A)** : le Secrétariat, avec un droit nouveau ; les Engagements décident seuls.
2. Écartée (B) : les Engagements ; la même personne saisirait et déciderait.
3. Écartée (C) : personne d'autre que le client ; aucune demande ne naîtrait du site tant que les clients ne s'y
   connectent pas.

Où vivent les formulaires (mon choix) : la saisie et l'annulation dans la page Demandes de prêt (la fiche d'un client y
mène déjà par « Ses demandes de prêt », qui préremplit le client) ; les garanties dans la fiche du prêt, où elles sont
déjà listées. Écarté : un formulaire de demande dans la fiche du client, qui doublerait la page.

## Ce qui change au serveur

1. `UtilisateurAutorise` : nouveau droit `SAISIR_DEMANDES` ; le Secrétariat reçoit `SAISIR_DEMANDES`,
   `CONSULTER_DEMANDES` (liste, fiche et éligibilité, en lecture) et `CONSULTER_PRODUITS` (liste des produits pour le
   formulaire).
2. `SecurityConfig` : `POST /api/demandes-pret` et `POST /api/demandes-pret/*/annuler` pour `ROLE_CLIENT` ou
   `SAISIR_DEMANDES`.
3. `DemandePretService.annuler` : quand le personnel annule, le motif est obligatoire (erreur sur le champ `motif` :
   « Le motif de l'annulation est obligatoire quand la banque annule une demande. ») ; pour tous, 255 caractères au
   plus. Le client garde son motif facultatif et son « Annulée par le client ».
4. `GarantieService` (crochets `avantCreation` et `avantModification` du CRUD générique), chaque erreur sur son champ :
   - `pret` : obligatoire ; « Le prêt n° 12 n'existe pas. » ; prêt en cours (`ACTIF`) seulement : « Le prêt n° 12 est
     remboursé : ses garanties ne changent plus. » ;
   - `typeGarantie` : obligatoire, 255 caractères au plus ; `description` : facultative, 255 au plus ;
   - `valeurEstimee` : obligatoire, plus grande que zéro ;
   - `dateEvaluation` : obligatoire, pas après aujourd'hui ;
   - en modification, le prêt ne change pas : absent du corps, il est repris ; différent, « Une garantie reste
     attachée à son prêt. »
5. Tests d'intégration : le Secrétariat dépose pour un client puis annule avec un motif ; sans motif, refus sur le
   champ `motif` ; il ne peut ni accorder ni refuser (403) ; les Engagements ne déposent pas (403) ; le chemin du client
   ne change pas ; chaque refus des garanties ; le prêt d'une garantie ne bouge pas ; `POST` et `PUT` répondent 201 et
   200. `MatriceDroitsIntegrationTest` mis à jour.

Aucune migration Flyway : les tables ne changent pas. Les droits nouveaux s'appliquent au prochain démarrage de
l'application.

## Les pages

**Demandes de prêt** (`/demandes-pret`) :

- « Nouvelle demande » (`SAISIR_DEMANDES`), fenêtre :
  - client (obligatoire, `ChoixClient`, prérempli avec celui de l'adresse `?client=`) ;
  - produit (obligatoire, liste de `GET /api/produits-pret`), et en aide ses limites : « De 500 000 à 10 000 000 FCFA,
    sur 6 à 60 mois, au taux de 9,5 % » ;
  - montant souhaité (obligatoire, plus grand que zéro, en FCFA) ; durée en mois (obligatoire, 1 à 360) ; hors des
    limites du produit, une remarque sans blocage : « En dehors des limites de ce produit : les Engagements en
    tiendront compte. » ;
  - objet du prêt (facultatif, 255 caractères au plus).
  - Envoi : `POST /api/demandes-pret` `{client: {idClient}, produitPret: {idProduit}, montantSouhaite,
    dureeSouhaiteeMois, motif}`. Réussite : la fiche de la nouvelle demande s'ouvre (« en attente de la décision des
    Engagements ») et la liste se recharge. Les erreurs du serveur s'affichent sous leur champ.
- Dans la fiche d'une demande en attente : « Annuler la demande » (`SAISIR_DEMANDES`), fenêtre avec le motif
  (obligatoire, 255 caractères au plus) et le rappel que l'annulation est définitive. Ensuite la fiche montre le statut
  « Annulée », la date et le motif (le cadre de la décision existe déjà). Un refus du serveur (« déjà décidée »)
  s'affiche dans la fenêtre.
- Le Secrétariat lit l'éligibilité mais n'a ni « Accorder le prêt » ni « Refuser la demande » ; l'introduction de la
  page le dit (saisie et annulation ; la décision revient aux Engagements). Pour les Engagements et l'administrateur,
  rien ne change.

**Prêts et échéances** (`/prets`, fiche d'un prêt, cadre « Garanties ») :

- Pour `GERER_PRETS` et un prêt en cours : « Ajouter une garantie », et « Modifier » sur chaque garantie. Prêt
  remboursé : la liste seule, avec la phrase « Prêt remboursé : ses garanties ne changent plus. »
- Fenêtre : type (obligatoire, texte avec en suggestion Hypothèque, Caution personnelle, Nantissement de compte, Gage
  de véhicule, Assurance décès-invalidité, et les types déjà présents sur ce prêt) ; description (facultative) ; valeur
  estimée (obligatoire, plus grande que zéro, en FCFA) ; date d'évaluation (obligatoire, aujourd'hui au plus tard).
- `POST /api/garanties` ou `PUT /api/garanties/{id}`, corps `{typeGarantie, description, valeurEstimee,
  dateEvaluation, pret: {idPret}}` ; puis la liste se relit. Les erreurs du serveur s'affichent sous leur champ.

## Navigation

- Le menu du Secrétariat gagne « Demandes de prêt » ; sa page d'accueil ne change pas (Console de fraude). Prêts et
  Recouvrement restent fermés au Secrétariat.
- La fiche d'un client montre au Secrétariat le lien « Ses demandes de prêt », qui existe déjà pour
  `CONSULTER_DEMANDES`.

## Laissé au constructeur

La mise en page des fenêtres, les libellés secondaires, le découpage en composants, la présentation du produit dans la
liste.

## Vérification

- Serveur : les tests d'intégration ci-dessus, la matrice des droits, toute la suite verte.
- Vitest : nouvelle demande (champs obligatoires, bornes, client prérempli, aide et remarque du produit, erreurs du
  serveur sous leur champ, ouverture de la demande créée) ; annulation (motif obligatoire, refus du serveur) ; boutons
  selon le rôle (Secrétariat, Engagements, administrateur) ; garanties (ajout, modification, contrôles, relecture de la
  liste, rien pour un prêt remboursé ni sans `GERER_PRETS`) ; menu du Secrétariat avec les vrais droits.
- eslint, prettier, construction sans avertissement.
- Parcours dans Edge, bureau et téléphone, sur une copie jetable de la base : le parcours des objectifs, plus un client
  sans adresse e-mail valide refusé sous le champ client, et l'administrateur qui lit sans pouvoir agir.
- `GUIDE_FRONTEND.md` : les droits du Secrétariat, la partie Crédit (saisie, annulation, garanties).
