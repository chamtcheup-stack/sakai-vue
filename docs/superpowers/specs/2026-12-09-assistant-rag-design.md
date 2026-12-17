# Assistant : questions sur les textes internes de l'entreprise, réponses rédigées par Amazon Bedrock

Conception du 2026-12-09, à valider par l'utilisateur. Sa demande : « maintenant active le RAG car dans mon code source
il est présent ». Ses réponses du même jour :

- choix A, Amazon Bedrock : « Je veux que l'IA travaille sur Amazon Bedrock en arrière-plan, mais que le résultat
  s'affiche directement dans le projet de l'entreprise. L'utilisateur ne doit pas aller sur Amazon, il reste sur notre
  application. Amazon sert juste à générer la réponse. » ;
- « 1 les textes internes de l'entreprise » : l'assistant lit seulement les textes internes, que l'administrateur gère
  sur le site ;
- « Oui A » : les réponses sont rédigées par Claude Opus 5.5 (Anthropic) sur Bedrock, appelé par le kit officiel
  d'Anthropic pour Java.

## Intention

Le module RAG (algorithmes #21 à #26 du référentiel, classés « perspective future ») est écrit mais coupé
(`app.rag.actif`). Il n'a pas de modèle de rédaction choisi ni de page sur le site, et le poste n'a aucun identifiant
AWS. L'utilisateur veut s'en servir. Un employé pose une question sur les procédures et les conditions de la SCE, puis
lit la réponse rédigée et ses sources sans quitter l'application. Amazon Bedrock travaille en coulisses : il calcule les
vecteurs de la recherche et rédige la réponse. L'administrateur tient la liste des textes que l'assistant connaît.

## Objectifs

- Le RAG est actif dans la configuration du projet (`app.rag.actif=true`) et rédige avec `anthropic.claude-opus-5-5`.
- Une page « Assistant » pour l'Administration, les Engagements et le Secrétariat : une question, la réponse, ses
  sources (titre et numéro du passage, texte du passage sur demande).
- Un onglet « Textes de l'assistant » pour l'administrateur seul : liste, ajout, modification, suppression. Chaque
  enregistrement fait analyser le texte par Bedrock.
- Toute panne côté Amazon s'affiche en clair sur la page, sans erreur 500 : aucun identifiant, modèle non activé, trop
  de demandes, réseau.
- Démontrable sans AWS dans un essai (faux Bedrock), puis chez l'utilisateur avec ses identifiants.

## Hors du périmètre

- Les documents scannés des clients et toute donnée de client (choix « 1 »).
- Une conversation suivie : chaque question est indépendante, la page garde seulement la dernière réponse.
- Le dépôt d'un fichier PDF ou Word : le texte se colle dans le formulaire.
- L'historique des questions, des statistiques d'usage, les questions posées par les clients.
- Une recherche vectorielle dans PostgreSQL (pgvector) : la recherche reste en Java, sur tous les passages.
- Créer la clé AWS et activer les modèles : l'utilisateur le fait lui-même (partie « Configuration AWS »).

## À ne pas faire

- Envoyer à Bedrock une donnée de client (fiche, document scanné).
- Écrire une clé AWS dans `application.properties`, `secrets.properties`, le code, un test ou la conversation, ou la
  demander à l'utilisateur.
- Appeler Amazon Bedrock pendant les essais : tests et parcours passent par un faux Bedrock.
- Toucher à sce_db, ou appliquer soi-même la migration V7.
- Afficher la réponse comme du HTML (`v-html`) : c'est du texte.
- Donner la gestion des textes à un autre rôle que l'administrateur.

## Contraintes (état du code au 2026-12-09)

- `RagController` et `RagPipelineService` n'existent que si `app.rag.actif=true` ; sinon `/api/rag/**` répond 404 au
  personnel autorisé. `BedrockEmbeddingService` (Titan Text Embeddings V2, 512 dimensions, `InvokeModel` du SDK AWS) et
  `BedrockLlmService` (API Converse) n'existent que si `app.rag.provider` vaut `bedrock` ou manque.
- Découpage en segments de 800 caractères qui se chevauchent de 100 ; recherche par similarité cosinus sur tous les
  passages, chargés en mémoire ; 4 passages par question. Ces valeurs restent.
- Table `chunks_documents` (V1) : `id_document`, `titre`, `numero`, `texte`, `embedding`, sans clé étrangère. Elle est
  vide en pratique : sans identifiants AWS, aucune indexation n'a pu réussir.
- `POST /api/rag/indexer` prend un `idDocument` choisi par l'appelant. `SecurityConfig` ouvre `/api/rag/**` à
  `CONSULTER_DOCUMENTS`, donc à l'Administration, aux Engagements et au Secrétariat.
- Le code Converse ne convient pas à Claude Opus 5.5 :
  - il envoie `temperature 0.2`, que ce modèle refuse (erreur 400) ;
  - il lit le premier bloc de la réponse, alors que ce modèle réfléchit toujours avant de répondre ;
  - il plafonne la réponse à 600 jetons, trop peu pour ce modèle.
- Région `app.aws.region`, eu-west-1 par défaut, commune à S3, Textract et Bedrock. D'après la documentation d'Anthropic,
  Claude sur Bedrock (point d'accès « bedrock-mantle ») est servi en eu-west-1. D'après la fiche AWS, Titan V2 aussi, à
  confirmer dans la console.
- Le poste de l'utilisateur n'a ni dossier `.aws`, ni variable `AWS_*`, ni outil `aws`.
- Une `ServiceIndisponibleException` donne une réponse 503 avec `{"erreur": message}`, et le site affiche ce message
  (`erreurs.js`). Le client HTTP du site attend 30 s ; ce délai s'allonge requête par requête, comme `DELAI_LECTURE`
  pour les documents.
- `MatriceDroitsIntegrationTest` échoue sur toute route non classée. Les tests d'intégration démarrent aujourd'hui avec
  `app.rag.actif=false` (`ApplicationSurH2`).
- Audit : l'annotation `@Audite` et `AuditService.TABLES`, où la table se déduit d'un mot de l'action.
- Kit d'Anthropic : `com.anthropic:anthropic-java` et `com.anthropic:anthropic-java-bedrock` 3.19.0, avec
  `BedrockMantleBackend.builder()`, qui accepte `region(...)` et `awsCredentialsProvider(...)`. Ses dépendances sont
  compatibles avec Spring Boot 4.1.2 : Jackson 2.19 ou plus (Spring en gère la 2.21.7), Kotlin, OpenTelemetry 1.62.
- Mêmes briques que les autres pages : `Champ`, `useFormulaire`, `peut()`, textes au « vous », page utilisable sur
  téléphone.

## Approches envisagées

Où travaille l'IA (choix de l'utilisateur : A) :

1. **Retenue (A)** : Amazon Bedrock, avec une clé d'accès que l'utilisateur installe sur la machine du serveur.
2. Écartée (B) : sans AWS. Les vecteurs seraient calculés sur le poste et la réponse serait faite des passages cités,
   sans rédaction.

Ce que lit l'assistant (choix : 1) :

1. **Retenue** : les textes internes, ajoutés par l'administrateur.
2. Écartée : les documents scannés des clients. Des données personnelles partiraient chez Amazon, et chaque question
   devrait se limiter à un seul client.
3. Écartée : les deux.

Qui rédige (choix : A) :

1. **Retenue** : Claude Opus 5.5 sur Bedrock, appelé par le kit officiel d'Anthropic. Ce kit ajoute environ 55 Mo de
   bibliothèques au jar de l'application.
2. Écartée : Amazon Nova avec le code Converse actuel, moins cher mais aux réponses moins fines.

Où garder les textes (mon choix) : une nouvelle table, `textes_assistant`, avec le texte complet, son titre et sa date.
Les passages restent dans `chunks_documents`, où `id_document` désigne le texte. Écarté : se passer de table et
retrouver les textes depuis leurs passages. Les chevauchements empêchent de rendre le texte d'origine, donc de le
modifier.

## Ce qui change au serveur

### Activation et réglages

Dans `application.properties`, avec un commentaire qui renvoie à la configuration AWS :

- `app.rag.actif=true` ;
- `app.rag.llm-model-id=anthropic.claude-opus-5-5` ;
- `app.rag.llm-fallback-model-id=anthropic.claude-opus-4-8`, le modèle de repli (vide : pas de repli) ;
- `app.rag.effort=medium`, parmi `low`, `medium`, `high`, `xhigh` et `max` (vide : le réglage du modèle).

Les mêmes valeurs servent de défaut dans le code. `additional-spring-configuration-metadata.json` est mis à jour. Aucun
identifiant AWS n'apparaît dans ces fichiers.

### Rédaction : `BedrockLlmService`

La classe garde son nom. Son contenu passe de l'API Converse au kit d'Anthropic :

- `BedrockMantleBackend` dans la région `app.aws.region` ;
- les identifiants viennent de la chaîne par défaut du SDK AWS : d'abord les variables `AWS_*`, puis
  `~/.aws/credentials`.

L'interface `LlmService` devient `String repondre(String consignes, String demande)`.

- **Requête** : les consignes en message système, les passages et la question en message de l'utilisateur. Réglages :
  `max_tokens` 16 000, effort `app.rag.effort`, délai de 60 s, une seule nouvelle tentative. Ni température ni réglage
  de réflexion : Opus 5.5 réfléchit toujours.
- **Réponse** : les blocs de texte mis bout à bout ; la réflexion est ignorée. Une réponse vide donne « L'assistant n'a
  pas pu formuler de réponse : reformulez votre question. »
- **Refus** (`stop_reason` « refusal ») : la demande repart une fois vers le modèle de repli. S'il refuse aussi, la
  réponse est « L'assistant ne peut pas répondre à cette question. »
- **Modèle vide** : 503 avec un message qui nomme `app.rag.llm-model-id`. `RagIndisponibleTest` reste valable.
- **Panne** : 503 avec « L'assistant ne peut pas joindre Amazon Bedrock : <raison>. Prévenez l'administrateur. » La
  raison dépend de l'erreur :

  | Erreur | Raison affichée |
  |---|---|
  | Identifiants absents ou refusés | « le serveur n'a pas d'identifiants AWS valides » |
  | Accès refusé | « le compte AWS n'a pas accès au modèle <id> » |
  | Modèle introuvable | « le modèle <id> est introuvable dans la région <région> » |
  | Trop de demandes | « trop de demandes en même temps, réessayez dans un instant », sans « Prévenez l'administrateur » |
  | Autre | « le service ne répond pas » |

  Le détail technique va au journal du serveur.

### Vecteurs : `BedrockEmbeddingService`

Le calcul est inchangé. Ses pannes prennent les mêmes messages que la rédaction. L'ancien texte, qui renvoyait à la
« perspective d'évolution » et tutoyait le lecteur, disparaît.

### Textes de l'assistant

- **Entité `TexteAssistant`**, table `textes_assistant`, créée par la migration `V7__textes_assistant.sql`, commune à
  PostgreSQL et à H2 :
  - `id_texte` (identité) ;
  - `titre` (255 caractères, unique, obligatoire) ;
  - `texte` (TEXT, obligatoire) ;
  - `date_mise_a_jour` (obligatoire).

  Au prochain démarrage de l'application, Flyway crée cette table dans la base de l'utilisateur.
- **`TexteAssistantService`**, actif seulement avec le RAG :
  - **Lister** : les textes par titre, avec le nombre de passages de chacun.
  - **Lire** un texte.
  - **Créer ou modifier** :
    - contrôles, qui renvoient une erreur 400 sur le champ concerné :
      - titre obligatoire, 255 caractères au plus, unique sans tenir compte de la casse ni des espaces autour (sinon
        « Un autre texte porte déjà ce titre. ») ;
      - texte obligatoire, 100 000 caractères au plus ;
    - les vecteurs sont calculés avant toute écriture. Ensuite, une seule transaction enregistre le texte et remplace
      tous ses passages, même quand seul le titre change. Si Bedrock échoue, la réponse est 503 et rien ne change ;
  - **Supprimer** : les passages puis le texte, dans une même transaction.
  - **Audit** : `CREATION_TEXTE_ASSISTANT`, `MODIFICATION_TEXTE_ASSISTANT` et `SUPPRESSION_TEXTE_ASSISTANT`.
    `{"TEXTE", "textes_assistant"}` entre dans `AuditService.TABLES`.
- **Routes** (toutes avec `GERER_ASSISTANT`) :

  | Route | Réponse |
  |---|---|
  | `GET /api/rag/textes` | `[{idTexte, titre, dateMiseAJour, nombrePassages}]` |
  | `GET /api/rag/textes/{id}` | les mêmes champs, plus `texte` |
  | `POST /api/rag/textes` `{titre, texte}` | 201, avec les champs d'une ligne de la liste |
  | `PUT /api/rag/textes/{id}` `{titre, texte}` | 200, avec les champs d'une ligne de la liste |
  | `DELETE /api/rag/textes/{id}` | 204 |

  Un texte inconnu donne 404 « Texte introuvable ».
- `POST /api/rag/indexer` et son enregistrement `DemandeIndexation` disparaissent : leur `idDocument` libre ne désigne
  aucun texte.

### Questions

- `POST /api/rag/question` `{question}` (`CONSULTER_DOCUMENTS`) répond
  `{reponse, sources: [{titre, numero, score, extrait}]}`. L'extrait est le texte du passage.
- La question est obligatoire et fait 1 000 caractères au plus ; sinon, erreur 400 sur le champ `question`.
- Sans aucun texte, la réponse arrive sans appel à Bedrock : 200, sources vides et « L'assistant ne connaît encore aucun
  texte de l'entreprise : l'administrateur doit en ajouter. »
- Les consignes données au modèle :
  - il est l'assistant interne de la SCE ;
  - il répond seulement d'après les extraits ;
  - sinon, il répond exactement « Je ne trouve pas cette information dans les textes de l'entreprise. » ;
  - il écrit en français, en quelques phrases et en texte simple : des tirets pour les listes, ni titres ni gras.

### Droits

- Une nouvelle permission, `GERER_ASSISTANT`, réservée à `ROLE_ADMIN`.
- Dans `SecurityConfig`, `/api/rag/textes` et `/api/rag/textes/**` demandent `GERER_ASSISTANT`, placés avant
  `/api/rag/**`, qui garde `CONSULTER_DOCUMENTS`.
- Les clients reçoivent 403.

### Essais du serveur

- `ApplicationSurH2` démarre le RAG avec un faux Bedrock (`app.rag.provider=essai`), sans aucun appel réseau :
  - les vecteurs sont déterministes, calculés sur les mots ;
  - la rédaction renvoie un texte prévisible.
- La matrice des droits classe les 6 routes : la question pour ADMIN, ENGAGEMENTS et SECRETARIAT, les 5 routes des
  textes pour ADMIN.
- Tests du service des textes et des questions : contrôles, unicité, remplacement des passages, suppression, échec de
  Bedrock sans aucune écriture, audit, cas sans aucun texte.
- `BedrockLlmService` est testé sans réseau : requête construite, lecture de la réponse, refus, traduction des erreurs.

## La page Assistant

```
 Assistant                          [Poser une question] [Textes de l'assistant]*
 ┌────────────────────────────────────────────────────────────────────────────┐
 │ Votre question                                                    12/1000 │
 │ [ Quelles pièces faut-il pour un prêt scolaire ?                         ] │
 │ Votre question part chez Amazon Bedrock : n'y mettez aucune donnée          │
 │ personnelle d'un client.                            [Poser la question]    │
 ├────────────────────────────────────────────────────────────────────────────┤
 │ Réponse                                                                    │
 │ Le client fournit sa carte d'identité, ses trois derniers bulletins de     │
 │ salaire et un relevé de compte de moins d'un mois.                         │
 │                                                                            │
 │ Sources                                                                    │
 │ • Procédure prêt, passage 2                          [Voir le passage]     │
 │ • Conditions des prêts scolaires, passage 1          [Voir le passage]     │
 └────────────────────────────────────────────────────────────────────────────┘
 * onglet visible de l'administrateur seul
```

- **Pendant l'attente** : le bouton est désactivé et affiche « L'assistant rédige sa réponse… ». La requête attend
  150 s au plus.
- **Réponse** : texte simple, avec ses retours à la ligne, dans une zone `aria-live="polite"`. La question reste dans
  le champ. Les sources viennent une ligne par passage, dans l'ordre de pertinence. « Voir le passage » déplie
  l'extrait. Le score n'est pas affiché.
- **Erreurs** :
  - 400 : le message s'affiche sous le champ ;
  - 503 : le message du serveur s'affiche au-dessus de la réponse ;
  - 404 sur la question ou sur la liste des textes : « L'assistant n'est pas activé sur le serveur. Prévenez
    l'administrateur. »

```
 Textes de l'assistant                                      [Ajouter un texte]
 ┌──────────────────────────────────┬──────────────┬──────────┬──────────────┐
 │ Titre                            │ Mis à jour   │ Passages │              │
 │ Conditions des prêts scolaires   │ 09/12/2026   │ 3        │ Modifier  ⋯  │
 │ Procédure prêt                   │ 09/12/2026   │ 7        │ Modifier  ⋯  │
 └──────────────────────────────────┴──────────────┴──────────┴──────────────┘
```

- **Liste vide** : « Aucun texte pour l'instant. Ajoutez les procédures et les conditions que l'assistant doit
  connaître. »
- **Fenêtre « Ajouter un texte » ou « Modifier le texte »** :
  - un champ Titre (255 caractères au plus) et un champ Texte (100 000 au plus, avec un compteur) ;
  - l'aide « Ce texte part chez Amazon Bedrock pour être analysé. » ;
  - pendant l'enregistrement, « Analyse du texte… », avec 300 s d'attente au plus ;
  - les erreurs s'affichent sous leur champ, et un 503 en haut de la fenêtre.
- **Supprimer** : la page demande d'abord une confirmation : « Supprimer « <titre> » ? L'assistant ne s'en servira
  plus. »

## Navigation

Une nouvelle page `assistant` :

- chemin `/assistant`, titre « Assistant », icône `pi pi-comments` ;
- dans la section « Banque au quotidien », après Documents ;
- ouverte par `CONSULTER_DOCUMENTS`, donc à l'Administration, aux Engagements et au Secrétariat ;
- absente de `ORDRE_ACCUEIL`.

## Configuration AWS (par l'utilisateur, une fois)

1. **Accès aux modèles.** Dans la console AWS, région Europe (Irlande), Amazon Bedrock : activer Titan Text Embeddings
   V2, Claude Opus 5.5 et Claude Opus 4.8 (le repli). Opus 5.5 a des conditions d'accès. En attendant, on peut mettre
   `anthropic.claude-opus-4-8` dans `app.rag.llm-model-id`.
2. **Utilisateur IAM.** En créer un réservé à l'application, avec seulement deux droits :
   - `bedrock:InvokeModel` sur Titan V2 ;
   - `bedrock-mantle:CreateInference` sur les deux modèles Claude.

   Lui créer ensuite une clé d'accès.
3. **Clé sur le serveur.** Sur la machine qui fait tourner Spring, écrire la clé dans
   `C:\Users\Admin\.aws\credentials`, profil `default`. Elle ne va jamais dans le projet.
4. **Redémarrage.** Redémarrer l'application : Flyway crée `textes_assistant`. Ajouter ensuite un premier texte, puis
   poser une question.

**Ce qui part chez Amazon** : les textes internes au moment de leur enregistrement, les questions et les 4 passages
retenus. Rien d'autre.

**Coût estimé** :
- Titan : négligeable.
- Claude Opus 5.5 : de l'ordre de 2 à 5 centimes de dollar par question, selon les tarifs de Bedrock, car la réflexion
  du modèle est facturée.

## Laissé au constructeur

- Le découpage en composants, les styles, l'ordre des colonnes et le texte exact des aides.
- Le mécanisme de repli : l'intercepteur du kit ou une seconde demande.
- La correspondance exacte entre les exceptions des deux SDK et les raisons affichées.
- La façon de calculer les faux vecteurs.

## Vérification

- **Serveur** : `mvn -o test` complet dans une copie, sur H2, sans aucun échec.
- **Site** : Vitest, eslint, prettier et la construction, sans aucun avertissement.
- **Parcours dans Edge** (bureau et téléphone), sur une copie jetable avec le faux Bedrock :
  - l'administrateur ajoute deux textes, en modifie un, en supprime un ;
  - le Secrétariat pose une question et lit la réponse et ses sources ;
  - une question vide affiche une erreur sous le champ ;
  - une panne simulée (503) s'affiche en clair ;
  - les Finances n'ont pas d'entrée « Assistant » ;
  - la console n'affiche aucune erreur.
- **Vrais appels à Bedrock** : faits par l'utilisateur, après la configuration AWS, avec la liste de contrôle du guide.
- **Documentation** : `GUIDE_FRONTEND.md`, parties 3, 12 et 14, plus la configuration AWS.
