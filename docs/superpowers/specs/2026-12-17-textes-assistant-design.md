# Textes de l'assistant : rédigés à partir du système

Conception du 2026-12-17, à valider par l'utilisateur.

## Demande et intention

Le 2026-12-17, l'utilisateur a demandé : « concernant le rag il manque des documents sur lesquels il va se baser pour
répondre, comment allons-nous les créer et surtout ils doivent respecter la cohérence du système déjà en place ». Parmi
trois façons de faire, il a choisi la première : « rédige les textes à partir du système ».

Pourquoi : l'assistant (fait le 2026-12-17) ne répond que d'après les textes que l'administrateur enregistre, et sce_db
n'en contient aucun. Un texte qui contredit l'application ferait annoncer par l'assistant une règle que le site refuse.

## Buts

- Un premier jeu de textes internes (procédures et conditions) sur ce que le personnel fait dans l'application. Seuls
  l'administrateur, les Engagements et le Secrétariat général interrogent l'assistant (`CONSULTER_DOCUMENTS`).
- Chaque fait d'un texte (chiffre, liste, statut, nom de page, rôle) vient du système, et sa source est connue.
- Un test échoue quand un fait d'un texte ne correspond plus à sa source, et il nomme le texte à corriger.
- L'utilisateur enregistre les textes par la page Assistant, et dispose de questions d'essai avec leurs réponses
  attendues.

## Non-buts

- De vrais documents de la SCE (façon B, écartée).
- Des textes produits automatiquement depuis la base, ou un import automatique.
- Tout changement de l'assistant lui-même : découpage, recherche, consignes, pages.
- L'enregistrement des textes dans sce_db par moi.

## Ce qui serait un échec, même avec des tests verts

- Un texte contredit le site : un taux, un statut, une limite, ou une action donnée au mauvais rôle.
- Un texte invente une règle que le système n'applique pas, par exemple des pénalités de retard ou un délai de réponse.
  Là où le système ne dit rien, les textes ne disent rien non plus : l'assistant répond alors « Je ne trouve pas cette
  information dans les textes de l'entreprise. », ce qui est juste.
- Un texte appelle la SCE une banque.
- Un texte donne des seuils de la détection de fraude : le Secrétariat et les Engagements, qui interrogent l'assistant,
  pourraient s'en servir pour passer dessous.

## Contraintes

- **Vocabulaire**
  - Écrire « la SCE ».
  - Employer les libellés du site : « Accordée », « En cours », « Illisible », « Promesse tenue »… (`service/libelles.js`).
  - Nommer les pages comme le menu : « Demandes de prêt », « Prêts et échéances », « Recouvrement »…
  - Nommer les rôles comme `RolesDeReference` les décrit : Administration, Engagements, Finances et comptabilité,
    Secrétariat général, Communication et marketing. Jamais les codes (`ROLE_…`, `GERER_…`).
  - Écrire les montants en FCFA, avec les espaces du site : 5 000 000 FCFA.
- **Écriture pour la recherche**
  - Le serveur coupe chaque texte en passages de 800 caractères qui se chevauchent de 100. Il n'envoie à Claude que les
    4 passages les plus proches de la question, sans les retours à la ligne.
  - Donc chaque paragraphe se comprend seul : on répète le sujet (« Le Crédit immobilier… », jamais « ce produit »).
  - Un fait par phrase, pas de tableau, des paragraphes de moins de 700 caractères.
- **Limites de la page** : titre de 255 caractères au plus, unique (casse ignorée) ; texte de 100 000 caractères au plus.
- **Données**
  - Les textes passent par la page Assistant, donc par le service : jamais d'INSERT.
  - L'utilisateur les enregistre lui-même avec le compte administrateur : chaque enregistrement fait calculer des
    vecteurs par Amazon Bedrock (payant).
  - Je ne fais aucun appel à AWS.
- **Produits et agences** : ils viennent des fichiers Mockaroo chargés dans sce_db (`donnees-mockaroo/generes/produits.json`,
  `agences.json`). Si l'un d'eux a été modifié depuis dans l'application, c'est l'application qui fait foi.

## Approches

- **A. Rédiger à partir du système (choisie).** Chaque fait est tiré du code ou des données. L'utilisateur relit, puis
  enregistre. Les textes restent en fichiers, gardés par des tests. Limite acceptée : un produit modifié plus tard dans
  l'application demande de corriger son texte à la main.
- **B. Les vrais documents de la SCE, confrontés au système.** Plus authentique, mais les vrais chiffres contrediraient les
  données fictives. Il faudrait aussi l'accord de la SCE pour les envoyer à Amazon.
- **C. Un mélange des deux.** Écarté avec B.

## Les dix textes

Ils sont rangés dans `src/main/resources/textes-assistant/` (serveur), un fichier par texte (`01-produits-de-pret.md`…).
La première ligne, `# Titre`, est le titre à saisir dans la page ; le reste est le texte.

1. **Les produits de prêt de la SCE**
   - Contenu : les 4 produits (taux annuel, durées, montants) ; la mensualité constante, la dernière échéance qui solde le
     capital ; la règle des 33 % d'endettement à l'octroi.
   - Sources : `produits.json` ; `PretService` (`calculerMensualite`, tableau d'amortissement, `ENDETTEMENT_MAX_POURCENT`).
2. **La demande de prêt, du dépôt à la décision**
   - Contenu :
     - qui la saisit : le client dans « Mes demandes de prêt », le Secrétariat général dans « Demandes de prêt » ;
     - qui décide : les Engagements ;
     - les statuts : En attente, Accordée, Refusée, Annulée ;
     - l'annulation : motif de 255 caractères au plus, obligatoire quand la SCE annule, facultatif pour le client ;
     - la demande hors des limites du produit : simple avertissement ;
     - la durée de 360 mois au plus.
   - Sources : `DemandePretService`, `UtilisateurAutorise`, `libelles.js`, `NouvelleDemande.vue`.
3. **Le prêt accordé : échéances et paiements**
   - Contenu : le prêt « En cours » ; le déblocage sur le compte du client ; une échéance par mois (À venir, En retard,
     Payée) ; les paiements encaissés par les Finances et comptabilité depuis l'échéancier du prêt (pages Prêts et
     échéances et Recouvrement) ; le prêt « Remboursé ».
   - Sources : `PretService`, `EcheanceService`, `TransactionService`, `UtilisateurAutorise`, `Echeancier.vue`.
4. **Les garanties d'un prêt**
   - Contenu : les 5 types ; ajout et modification par les Engagements ; rien sur un prêt remboursé ; 255 caractères au
     plus.
   - Sources : `libelles.js` (`TYPES_GARANTIE`), `GarantieService`.
5. **Les impayés et les relances**
   - Contenu :
     - la page Recouvrement et ses tranches de retard ;
     - une relance : canal (Appel, SMS, Visite, Courrier), résultat, promesse de paiement à 90 jours au plus avec montant
       facultatif, commentaire de 500 caractères au plus ;
     - l'état de la promesse ;
     - les Engagements seuls relancent.
   - Sources : `RelanceService`, `service/recouvrement.js`, `libelles.js`.
6. **Les pièces justificatives et la vérification des documents**
   - Contenu :
     - les 6 types de pièces ;
     - le dépôt : par le client dans « Mes documents », par le Secrétariat dans « Documents », jusqu'à 20 fichiers par
       lot ;
     - la lecture automatique et le score de confiance ;
     - la comparaison des champs (Concorde, Diffère, Non lu, À vérifier à l'œil) ;
     - les statuts (En attente, Incomplet, Illisible, Validé, Rejeté) ;
     - qui valide : le Secrétariat général.
   - Sources : `DocumentService`, `espaceClient.js`, `libelles.js`, la page Documents.
7. **Les comptes et les opérations**
   - Contenu :
     - le numéro de compte (CM suivi de 10 chiffres, attribué par la SCE) ;
     - les statuts (Actif, Bloqué, Fermé) ;
     - les opérations (Dépôt, Retrait, Virement, Versement, Remboursement, Annulation), faites au Guichet par les
       Finances ;
     - le virement du client : depuis ses comptes, vers un numéro de compte de la SCE, mot de passe redemandé.
   - Sources : `CompteService`, `TransactionService`, `VirementClientService`, `UtilisateurAutorise`.
8. **Les alertes de fraude : les traiter**
   - Contenu : le principe seulement. Les opérations des clients sont examinées ; une alerte a un niveau (Moyen, Élevé)
     et un statut (Nouvelle, En revue, Fraude confirmée, Faux positif) ; le Secrétariat général la traite dans la
     Console de fraude. Aucun seuil, et rien sur les opérations qui ne sont pas examinées.
   - Sources : `ReglesFraude`, `libelles.js`, `UtilisateurAutorise`.
9. **Qui fait quoi à la SCE**
   - Contenu : les 5 rôles du personnel, ce que chacun peut faire, sa page d'accueil, et qui peut interroger l'assistant.
   - Sources : `RolesDeReference`, `UtilisateurAutorise.TABLE_PERMISSIONS`, `navigation.js`.
10. **Les agences de la SCE**
    - Contenu : les 4 agences (nom, ville, adresse, téléphone, code).
    - Source : `agences.json`.

Exemple du style attendu (extrait du texte 1) :

> Crédit immobilier : taux annuel de 8,5 %, durée de 60 à 180 mois, montant de 5 000 000 à 60 000 000 FCFA.
>
> Un prêt de la SCE n'est accordé que si l'endettement du client reste à 33 % au plus de son revenu mensuel, en comptant
> ses charges mensuelles et la mensualité du nouveau prêt.

## Comment la cohérence est vérifiée

- **Phrases repères** : chaque fait vérifiable est écrit dans une phrase repère au format fixe, comme la ligne du Crédit
  immobilier ci-dessus. Les tests reconstruisent cette phrase depuis la source et la cherchent dans le bon texte.
- **Test du serveur** (JUnit, `TextesAssistantTest`) :
  - il lit les dix fichiers et vérifie le titre en première ligne, les limites de longueur, des titres tous différents
    et l'absence de « banque » ;
  - il vérifie les faits dont la source est dans le serveur : constantes des services, rôles, et fichiers Mockaroo des
    produits et des agences, lus comme les autres tests Mockaroo (`essai.mockaroo.dossier`).
- **Test du site** (Vitest, `textesAssistant.spec.js`) :
  - il lit les mêmes fichiers (`../src/main/resources/textes-assistant/`) ;
  - il vérifie les faits dont la source est dans le site : types de garantie, types de pièces, libellés des statuts,
    noms des pages ;
  - il est sauté si le dossier manque (site copié seul).
- **Fait changé** : le test devient rouge et nomme le texte et la phrase à corriger.

## Vérification

- Sur la copie jetable, avec le faux Bedrock : les dix textes sont enregistrés par la page Assistant avec le compte
  d'essai administrateur, acceptés, et découpés en passages. Une question montre ses sources. Aucun appel à AWS.
- Pour l'utilisateur, une liste d'environ dix questions d'essai avec la réponse attendue et le texte source, dans
  `GUIDE_FRONTEND.md`, partie 18. Exemples :
  - « Quel est le taux du crédit immobilier ? » → 8,5 % par an ;
  - « Le motif est-il obligatoire pour annuler une demande ? » → oui quand la SCE annule, non pour le client ;
  - « Combien de jours au plus pour une promesse de paiement ? » → 90 ;
  - une question hors sujet → « Je ne trouve pas cette information… ».

## Ce que fait l'utilisateur ensuite

1. Vérifier dans la page « La SCE » que les produits et les agences sont toujours ceux des textes ; sinon me le dire.
2. Relire les dix textes et corriger ce qui ne lui convient pas.
3. Démarrer l'application, se connecter en administrateur, puis ajouter chaque texte dans Assistant › Textes : le titre
   est la première ligne sans le « # », le texte est le reste.
4. Poser les questions d'essai.

## Laissé au constructeur

La formulation exacte, l'ordre des paragraphes, les noms des fichiers, la façon dont les tests lisent les sources.
Seules règles : une phrase repère par fait vérifiable, et rien qui ne soit dans le système.
