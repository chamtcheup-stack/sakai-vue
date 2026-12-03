# Crédit : demandes de prêt, prêts et échéances, recouvrement, puis relances

Conception du 2026-12-03, à valider par l'utilisateur. Ses choix : « Fais A ensuite B » (A : suivi des impayés, sans
changement de la base ; B : suivi des relances) et « Les engagements » (qui fait les relances).

## Intention

Continuer le site du personnel avec le cycle du crédit, pour montrer la logique du serveur de bout en bout : les
Engagements étudient une demande (éligibilité : bornes du produit, endettement d'au plus 33 % en comptant les prêts en
cours) puis l'accordent (prêt, échéancier, fonds versés sur un compte du client) ou la refusent ; les Finances
encaissent les échéances dans l'ordre ; les impayés se suivent sur une page de recouvrement, où les Engagements notent
leurs relances et les promesses de paiement des clients (phase B). Suite des quatre pages du 2026-12-03 (même site,
mêmes briques).

## Objectifs

- **Phase A** : trois pages dans une nouvelle section « Crédit » du menu (Demandes de prêt, Prêts et échéances,
  Recouvrement), sans droit nouveau ni changement de la base.
- **Phase B** : un journal des relances (table, règles, droit `RELANCER_IMPAYES` des Engagements), visible sur la page
  Recouvrement et dans la fiche d'un prêt.
- Chaque règle du serveur se voit : éligibilité chiffrée, refus expliqués, ordre des échéances, fonds insuffisants,
  promesse tenue ou non.
- Un parcours démontrable à deux fenêtres : les Engagements accordent, les Finances encaissent ; puis la relance d'un
  impayé.

## Hors du périmètre

- La saisie d'une demande par le personnel : seul un client connecté en dépose une, et les clients ne se connectent pas
  au site. Pour un client venu à l'agence : « Accorder un prêt sans demande » (`POST /api/prets`, déjà permis aux
  Engagements).
- L'annulation d'une demande (route réservée au client).
- Pénalités de retard, rééchelonnement, contentieux, provisions.
- Ajouter ou modifier des garanties et des produits de prêt (pages Garanties et Produits de prêt plus tard) : les
  garanties se lisent dans la fiche d'un prêt, les produits dans le formulaire du prêt sans demande.
- Simuler un prêt avant de l'accorder : le refus du serveur donne déjà le calcul.
- Documents, Modèles de fraude, journaux, Analyses Excel : groupes suivants.
- Créer des données dans sce_db.

## À ne pas faire

- Proposer aux Finances d'accorder ou de refuser, ou aux Engagements d'encaisser : séparation des tâches validée le
  2026-11-24 (« qui accorde un prêt n'encaisse pas »).
- Recalculer dans le navigateur une règle du serveur (mensualité, endettement, éligibilité, ordre des échéances).
- Un bouton de suppression ; une relance enregistrée ne se modifie ni ne se supprime.
- Phase A : toucher à la table des droits. Phase B : y ajouter seulement `RELANCER_IMPAYES` pour `ROLE_ENGAGEMENTS`.

## Contraintes

- Les contrôleurs passent par les services ; toute donnée passe par les services et leurs règles.
- Textes au « vous », en français ; utilisable sur téléphone ; un état s'affiche toujours avec une icône et un libellé.
- Mêmes briques que les quatre pages : PrimeVue, `useListeServeur` (`X-Total-Count`), `useFormulaire` et `Champ`,
  `Statut`, `Tuile`, `ChoixClient`, `ChoixCompte`, `service/format.js`, `service/libelles.js`, feuille d'impression de
  `styles/sce.css` (une seule `zone-impression` à l'écran au moment d'imprimer).
- Tranches de retard : les mêmes que le classeur Excel (`Calculs.TRANCHES`) : 1 à 30, 31 à 60, 61 à 90, 91 à 180, plus
  de 180 jours. Les chiffres de la page et du classeur doivent se recouper.
- Phase B : migration Flyway `V6` dans `db/migration/commun` (H2 et PostgreSQL). Au prochain démarrage de
  l'application, elle crée la table dans la base configurée (sce_db).

## Approches envisagées

Phase A :

1. **Retenue** : les pages dans le site Vue, plus deux petits ajouts au serveur sans droit nouveau (éligibilité
   chiffrée, messages lisibles).
2. Calculer la mensualité et l'endettement dans le navigateur : la règle serait recopiée, et les deux calculs
   pourraient diverger.
3. Ne rien changer au serveur : « Demande éligible » sans aucun chiffre, et des messages comme « La demande n°12 est
   REFUSEE : seule une demande EN_ATTENTE peut être octroyée ».

Phase B :

1. **Retenue** : une table `relances`, un service avec ses règles, un droit `RELANCER_IMPAYES`.
2. Le journal d'audit : une relance n'y serait qu'une phrase, sans promesse à suivre.
3. Une note sur le prêt : remplacée à chaque relance, sans historique.

Qui relance : les Engagements (choix de l'utilisateur). Écartés : les Finances, les deux, un nouveau rôle
« Recouvrement ».

## Ce qui change au serveur

### Phase A

- **Éligibilité chiffrée** : `GET /api/demandes-pret/{id}/eligibilite` garde `eligible` et `motif`, et renvoie aussi
  `mensualite` (estimée au taux du produit), `tauxEndettement` (en %, charges et mensualités des prêts en cours et
  mensualité estimée, divisées par le revenu), `limiteEndettement` (33) et `mensualitesEnCours`. Une valeur que l'on ne
  peut pas calculer (revenu absent, par exemple) vaut `null`. Le revenu n'est pas renvoyé.
- **Messages lisibles**, ceux que ces pages peuvent afficher (`PretService`, `DemandePretService`, `EcheanceService`,
  et le message du compte sans employé de `UtilisateurDashboardService`) : au « vous » ; statuts en clair (« en
  attente », « accordée », « refusée », « annulée ») ; montants « 500 000 FCFA », pourcentages « 41,20 % », dates
  « 15/01/2026 » ; aucun nom de champ technique dans le texte (le champ reste dans la réponse, pour s'afficher sous la
  bonne case). Les routes et leur vocabulaire (`octroyer`) ne changent pas.

### Phase B

- **Table `relances`** (V6) : identifiant ; prêt ; échéance visée (la plus ancienne échéance en retard au moment de la
  relance) ; date et heure de la relance ; canal (`APPEL`, `SMS`, `VISITE`, `COURRIER`) ; résultat (`JOINT`,
  `INJOIGNABLE`, `PROMESSE`, `REFUS`) ; date promise ; montant promis ; commentaire (500 caractères au plus) ; agent
  (l'employé).
- **Règles** (`RelanceService`) :
  - le prêt existe, il est en cours et il a au moins une échéance en retard, sinon refus (« rien à relancer ») ;
  - l'agent est l'employé rattaché au compte connecté (sinon refus, comme pour accorder un prêt) ; la date de la
    relance est celle du serveur ;
  - résultat « promesse » : date promise obligatoire, d'aujourd'hui à 90 jours plus tard ; montant promis facultatif,
    supérieur à 0 ;
  - autre résultat : ni date ni montant promis (refus sous le champ) ;
  - chaque relance est inscrite au journal d'audit (`RELANCE_IMPAYE`).
- **État d'une promesse**, calculé à la lecture : *tenue* si l'échéance visée a été payée au plus tard à la date
  promise ; *non tenue* si cette date est passée sans ce paiement ; *à venir* sinon. Le montant promis est informatif.
- **Routes** : `POST /api/prets/{id}/relances` (`RELANCER_IMPAYES`, réponse 201) ; `GET /api/prets/{id}/relances`
  (`CONSULTER_PRETS`, la plus récente d'abord) ; `GET /api/relances/dernieres` (`CONSULTER_PRETS` : la dernière relance
  de chaque prêt en retard).
- **Droit** `RELANCER_IMPAYES` : `ROLE_ENGAGEMENTS` seulement ; la matrice des droits classe les nouvelles routes ; le
  commentaire de `TABLE_PERMISSIONS` note la décision du 2026-12-03.

## Les pages

| Page | Contenu | Agit | Lit seulement |
|---|---|---|---|
| Demandes de prêt (`/demandes-pret`) | liste filtrée par statut (« en attente » par défaut, la plus ancienne d'abord) et par client ; chiffres : en attente, accordées, refusées ; fiche : client, produit et ses bornes, montant, durée, motif du client, décision ; éligibilité chiffrée (demande en attente) ; accorder : choix du compte qui reçoit les fonds parmi les comptes actifs du client, récapitulatif, confirmation ; refuser : motif obligatoire, lu par le client | Engagements | Finances, Admin |
| Prêts et échéances (`/prets`) | liste filtrée par statut et par client ; fiche du prêt : conditions, valideur, compte de déblocage, chiffres (mensualité, payé, reste dû, prochaine échéance), échéancier imprimable, garanties ; encaisser l'échéance due : compte prélevé, vérification, reçu imprimable ; accorder un prêt sans demande | Finances (encaisser) ; Engagements (prêt sans demande) | Admin |
| Recouvrement (`/recouvrement`) | impayés regroupés par prêt : client, échéances en retard, montant en retard, jours de retard, tranche ; chiffres : montant en retard, prêts et clients concernés, montant par tranche ; filtres par tranche et par client ; encaisser depuis la ligne ; phase B : dernière relance et état de sa promesse, filtres « jamais relancé », « promesse non tenue », « promesse à venir », relancer | Finances (encaisser) ; Engagements (relancer, phase B) | Admin |

- Les pages se répondent par l'adresse : une demande ouvre la fiche du client (`/clients?client=…`) et, accordée, son
  prêt (`/prets?pret=…`) ; un prêt ouvre son client et son compte de déblocage (`/comptes?compte=…`) ; une ligne du
  recouvrement ouvre son prêt. La fiche d'un client gagne les liens « Ses demandes » et « Ses prêts », pour qui a le
  droit de les lire.
- Une échéance s'affiche « en retard » dès que sa date est passée sans paiement, même avant le marquage de la nuit
  (comme la liste des retards du serveur). Le montant en retard d'une échéance est le montant dû moins un acompte
  éventuel (comme le classeur Excel).
- Accorder : le bouton est désactivé, avec la raison, pour une demande non éligible ; un client sans compte actif
  reçoit le message de demander l'ouverture d'un compte aux Finances. Après l'accord : le numéro du prêt, le montant
  versé et le compte, avec les liens vers le prêt et le relevé.
- Encaisser : seulement l'échéance la plus ancienne non payée (règle du serveur), pour son montant dû ; compte prélevé :
  le compte de déblocage par défaut, ou un autre compte du client, avec son solde ; un refus du serveur (fonds
  insuffisants, compte bloqué) s'affiche dans le cadre.
- Relancer (phase B) : fenêtre avec le canal, le résultat, la date et le montant promis pour une promesse, un
  commentaire ; un refus du serveur s'affiche sous son champ. Dans la fiche du prêt, l'historique des relances : date,
  agent, canal, résultat, promesse et son état.
- Les données de la page Recouvrement arrivent en une fois (`GET /api/echeances/en-retard`, sans pagination) : 699
  échéances en tout dans sce_db aujourd'hui. Une pagination côté serveur viendra si la liste grandit.

## Navigation

- Une section « Crédit », après « Banque au quotidien » : Demandes de prêt, Prêts et échéances, Recouvrement, chacune
  selon les permissions (`CONSULTER_DEMANDES`, `CONSULTER_PRETS`, `CONSULTER_PRETS`).
- Page d'accueil : Supervision pour l'administrateur, Console de fraude pour le Secrétariat, Guichet pour les Finances,
  **Demandes de prêt pour les Engagements**, La SCE pour les autres rôles.
- Phase B : dans Supervision › Comptes du personnel, l'aide du champ « Employé » dit qu'il faut aussi un employé pour
  relancer.

## Laissé au constructeur

La mise en page exacte, les libellés secondaires, la taille des pages de résultats, le découpage en composants, les
tris secondaires.

## Vérification

- Serveur : tests de l'éligibilité chiffrée et des messages ; phase B : règles des relances, état des promesses (tenue,
  non tenue, à venir), migration sur H2, matrice des droits (routes classées, droit donné aux seuls Engagements) ;
  toute la suite verte.
- Site : Vitest pour chaque page, eslint, prettier, construction sans avertissement.
- Parcours complet dans Edge, bureau et téléphone, sur une copie jetable de la base :
  - les Engagements étudient une demande et la refusent, en accordent une autre (ligne « Versement » sur le relevé),
    et un prêt sans demande est refusé pour endettement ;
  - les Finances encaissent la première échéance du nouveau prêt (ligne « Remboursement »), puis une échéance en
    retard depuis Recouvrement ; un encaissement est refusé pour fonds insuffisants ;
  - phase B : les Engagements notent une relance avec promesse ; elle devient « tenue » après l'encaissement ;
  - l'administrateur lit les trois pages sans agir ; les Finances ne relancent pas ; les Engagements n'encaissent pas.
