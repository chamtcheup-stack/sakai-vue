# Quatre pages métier : Clients, Comptes et relevés, Guichet, Console de fraude

Conception validée par l'utilisateur le 2026-12-03 (« Je suis d'accord pour ta proposition, commence le travail »).

## Intention

Montrer, dans le site du personnel, la logique du serveur sur un parcours complet : le Secrétariat inscrit un client,
les Finances lui ouvrent un compte puis font une opération au guichet, le Fraud Watcher (règles, puis ML) l'analyse,
et l'alerte arrive en direct sur la console où le Secrétariat la traite. Ces pages s'ajoutent aux trois pages
existantes (connexion, Supervision, La SCE). C'est le premier des groupes proposés le 2026-12-03 ; Crédit, Échéances,
Documents et Modèles de fraude viendront ensuite.

## Objectifs

- Quatre pages, ouvertes selon les permissions que le serveur renvoie (`GET /api/moi`) ; une action n'apparaît que
  pour qui a le droit de la faire.
- Chaque règle du serveur se voit : erreur sous le bon champ, refus expliqué (fonds insuffisants, compte bloqué,
  alerte déjà traitée, annulation impossible…).
- Un parcours démontrable à deux fenêtres : Finances au guichet, Secrétariat sur la console.

## Hors du périmètre

- L'espace client (virements, demandes de prêt) : les clients ne se connectent pas au site pour l'instant.
- Crédit, Échéances, Documents, Modèles de fraude : groupes suivants.
- Créer des comptes du personnel ou des données dans sce_db : l'utilisateur crée lui-même ses comptes Secrétariat et
  Finances (Supervision › Comptes du personnel).

## À ne pas faire

- Ajouter un droit ou toucher à la table des droits validée le 2026-11-24 (`UtilisateurAutorise.TABLE_PERMISSIONS`).
- Montrer au caissier le résultat de l'analyse de fraude : qui saisit les opérations ne classe pas leurs alertes.
- Ajouter un bouton de suppression (règle du site).

## Contraintes

- Les contrôleurs passent par les services ; toute donnée passe par les services et leurs règles.
- Textes au « vous », en français ; utilisable sur téléphone ; un état s'affiche toujours avec une icône et un libellé.
- Mêmes briques que la Supervision : PrimeVue, tableaux paginés par le serveur (`X-Total-Count`), `useFormulaire`
  et `Champ`, `useDirect` pour le direct STOMP, `Statut`, `Tuile`, `service/format.js`, `service/libelles.js`.
- Pièges connus : les classes Tailwind perdent contre le CSS de Sakai et de PrimeVue (marges et `hidden` sur un
  cadre) ; une grille sans `grid-cols-1` déborde sur téléphone ; onglets PrimeVue avec `lazy`.

## Approches envisagées

1. **Retenue** : les pages dans le site Vue, plus trois petits ajouts au serveur, sans aucun droit nouveau.
2. Sans toucher au serveur : impossible de chercher un compte par son numéro, et la console devrait relire les relevés
   du client pour chaque alerte (lent, et une alerte reçue en direct n'aurait pas son opération).
3. Reprendre `fraude.html` : jeton à coller, hors du site et de sa session ; ne couvre que la fraude.

## Ce qui change au serveur

- **Recherche des comptes** : `GET /api/comptes?recherche=` trouve le texte dans le numéro de compte, le nom ou le
  prénom du titulaire, sans tenir compte des majuscules. Les autres filtres restent.
- **Alertes de fraude complètes** : chaque alerte, dans les réponses de `/api/fraude/**` comme dans les messages en
  direct (STOMP et SSE), porte aussi son opération (montant, type, sens, date, numéro et identifiant du compte), le nom
  du client et le nom de l'analyste qui l'a prise. Aucun droit nouveau : le Secrétariat lit déjà ces opérations dans
  les relevés des comptes (`CONSULTER_COMPTES`).
- **Messages au « vous »** : les messages d'erreur que ces pages peuvent afficher (par exemple « retire ou vire cet
  argent » à la fermeture d'un compte).

## Les pages

| Page | Contenu | Agit | Lit seulement |
|---|---|---|---|
| Clients (`/clients`) | recherche (nom, prénom, e-mail, téléphone) et ville ; fiche du client avec ses comptes ; inscription et modification ; nouveau mot de passe d'un client | Secrétariat (inscrire, modifier) ; Admin (mot de passe) | tout le personnel ; revenus et charges cachés à qui n'a pas `CONSULTER_REVENUS` |
| Comptes et relevés (`/comptes`) | recherche par numéro ou titulaire, statut, type ; fiche du compte ; ouverture (dépôt initial = opération « Dépôt ») ; bloquer, débloquer, fermer, modifier le type ou la devise ; relevé sur une période, imprimable | Finances | Admin, Engagements, Secrétariat |
| Guichet (`/guichet`) | choix du compte ; dépôt ou retrait avec confirmation ; reçu avec le nouveau solde ; liste des opérations filtrée, annulation avec motif | Finances | Admin |
| Console de fraude (`/fraude`) | chiffres sur 30 jours ; état du direct et de la liaison ML ; alertes ouvertes en direct, avec leur opération, leurs motifs et les avis des règles et du ML ; prise en charge et décision (confirmée ou faux positif) ; analyse d'une opération et rattrapage | Secrétariat | Admin |

- Les pages se répondent par l'adresse : une fiche client ouvre ses comptes (`/comptes?client=…`), un compte ouvre son
  guichet (`/guichet?compte=…`), une alerte ouvre la fiche du client et le relevé du compte.
- Une décision sur une alerte est définitive : elle se confirme dans une boîte de dialogue, qui rappelle qu'elle sert
  aussi d'exemple au modèle supervisé.

## Navigation

- Menu en deux sections : « Tableaux de bord » (Supervision, La SCE) et « Banque au quotidien » (Clients, Comptes et
  relevés, Guichet, Console de fraude), chaque entrée selon les permissions.
- Page d'accueil après la connexion : Supervision pour l'administrateur, Console de fraude pour le Secrétariat, Guichet
  pour les Finances, La SCE pour les autres rôles.

## Laissé au constructeur

La mise en page exacte, les libellés secondaires, la taille des pages de résultats, le découpage en composants.

## Vérification

- Serveur : tests d'intégration des deux changements (recherche des comptes, alertes complètes en REST et en direct),
  matrice des droits inchangée, toute la suite verte.
- Site : Vitest pour chaque page, eslint, prettier, construction sans avertissement.
- Parcours complet dans Edge, bureau et téléphone, sur une copie jetable de la base : inscription d'un client, ouverture
  d'un compte, opération inhabituelle au guichet, alerte reçue en direct sur la console, prise en charge et décision,
  relevé ; puis les vues en lecture seule de l'administrateur.
