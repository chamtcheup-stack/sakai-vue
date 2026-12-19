# Assistant : Amazon Nova 2 Lite à la place de Claude — conception

Date : 2026-12-19. Demande de l'utilisateur : « oui, passe à Amazon Nova 2 Lite ».

Contexte, vérifié le 2026-12-19 :
- le premier appel réel à Claude Opus 4.8 a été refusé : 403 « anthropic.claude-opus-4-8 is not available for this
  account » ;
- le compte AWS est en formule gratuite, qui exclut les offres payantes d'AWS Marketplace, dont Claude ;
- en eu-west-1, Amazon Nova 2 Lite (profil européen `eu.amazon.nova-2-lite-v1:0`) est utilisable sans abonnement,
  comme Titan. Son usage est déduit des crédits gratuits.

## Ce qui est décidé par l'utilisateur

- L'assistant rédige ses réponses avec Amazon Nova 2 Lite sur Amazon Bedrock. C'était la première des trois voies
  proposées ; les deux autres étaient Gemini gratuit et un modèle local.

## Objectifs, non-objectifs, anti-objectifs

Objectifs :
- l'assistant répond avec Nova 2 Lite, payé par les crédits, et les données restent en Europe ;
- Claude reste possible par un simple réglage, sans perdre le code actuel ;
- les réglages, le guide et les tests sont à jour.

Non-objectifs :
- les vecteurs restent calculés par Titan Text Embeddings V2, déjà utilisable : aucun texte à réenregistrer ;
- le site ne change pas, sauf un commentaire ;
- aucun autre fournisseur (Mistral, gpt-oss…) : un modèle qui n'est ni Claude ni Nova est refusé clairement ;
- pas d'affichage de la réponse au fil de l'eau.

Anti-objectifs (échec, même si tout marche) :
- un appel à AWS pendant les vérifications ;
- un serveur qui ne démarre plus à cause d'un réglage : une erreur de réglage donne un 503 expliqué, comme aujourd'hui ;
- une clé AWS dans un fichier du projet ;
- le code de Claude supprimé ou cassé.

## Approches

| Sujet | Retenue | Écartées |
|---|---|---|
| Fournisseur | Nova 2 Lite sur Bedrock, profil européen | Gemini gratuit : Google peut utiliser les données, quotas, nouvelle clé. Modèle local : 5,9 Go de mémoire, donc trop lent et faible en français. Claude en formule payante : pas gratuit |
| Appel | API Converse du SDK AWS, déjà dans le projet (`bedrockruntime`, version 2.48.4) | Le point d'accès bedrock-mantle, réservé aux modèles d'Anthropic. InvokeModel avec un JSON écrit à la main |
| Choix du modèle | Un aiguillage sur l'identifiant du modèle : `anthropic.…` va à Claude, `….amazon.nova-…` à Nova, autre chose donne un 503 | Un nouveau réglage `app.rag.provider=nova`, qu'il faudrait tenir d'accord avec l'identifiant. Converse pour tous les modèles, Claude compris : abandonne le kit d'Anthropic choisi le 2026-12-09 |

## Comment l'assistant appelle Nova

Une nouvelle classe `NovaLlmService` implémente `LlmService`. Son client `BedrockRuntimeClient` vise la région
`app.aws.region` avec les identifiants du poste (chaîne par défaut), comme Titan.

La demande Converse :
- les consignes partent en `system`, et la demande (extraits et question) en message de l'utilisateur ;
- ni température ni limite de jetons : AWS les interdit en raisonnement `high`, et le modèle règle sa longueur. Les
  consignes demandent déjà des réponses de quelques phrases ;
- le raisonnement suit `app.rag.effort` :
  - `low`, `medium` ou `high` l'allument : `additionalModelRequestFields` vaut
    `{"reasoningConfig": {"type": "enabled", "maxReasoningEffort": "<effort>"}}` ;
  - vide, il reste éteint, ce qui est le réglage par défaut du modèle ;
  - `xhigh` ou `max`, propres à Claude, donnent un 503 « L'assistant n'est pas configuré : le réglage app.rag.effort… ».

La réponse :
- seuls les blocs de texte forment la réponse. Les blocs de raisonnement, toujours masqués (« [REDACTED] »), sont
  ignorés ;
- une réponse vide donne « L'assistant n'a pas pu formuler de réponse : reformulez votre question. » ;
- un `stopReason` à `content_filtered` ou `guardrail_intervened` compte comme un refus. La demande repart alors une fois
  vers le modèle de repli, s'il est réglé, différent et lui aussi un Nova. Sinon : « L'assistant ne peut pas répondre à
  cette question. ».

Délais et pannes :
- 60 secondes par tentative, et une nouvelle tentative sur panne passagère, comme pour Claude. Le site, qui attend
  150 secondes, ne change pas ;
- `PanneBedrock` traduit déjà les erreurs du SDK AWS : identifiants, accès au modèle, modèle introuvable, trop de
  demandes. Seuls ses commentaires citeront Nova ;
- le client est fermé à l'arrêt du serveur.

## Aiguillage

Quand `app.rag.provider=bedrock`, une classe de configuration crée l'unique `LlmService` :
- si l'identifiant commence par `anthropic.` : `BedrockLlmService`. La classe ne change que dans son enregistrement :
  elle perd ses annotations Spring, et son constructeur public reste ;
- sinon : `NovaLlmService`. À chaque question, il vérifie ses réglages et répond par un 503 expliqué si :
  - l'identifiant est vide ;
  - ce n'est pas un modèle Nova : « modèle … non pris en charge : Claude (anthropic.…) ou Amazon Nova
    (eu.amazon.nova-…) » ;
  - le modèle de repli n'est pas un Nova.

`app.rag.provider=essai` (faux Bedrock) ne change pas.

## Réglages

| Réglage | Avant | Après |
|---|---|---|
| `app.rag.llm-model-id` | `anthropic.claude-opus-4-8` | `eu.amazon.nova-2-lite-v1:0` |
| `app.rag.llm-fallback-model-id` | `anthropic.claude-opus-4-8` | vide (pas de repli) |
| `app.rag.effort` | `medium` | `low` : raisonnement léger, réponses plus rapides ; `medium` et `high` restent possibles |
| `app.rag.embedding-model` | `amazon.titan-embed-text-v2:0` | inchangé |

Les valeurs par défaut du code et la description des réglages (`additional-spring-configuration-metadata.json`)
suivent. Pour revenir à Claude, il faut remettre `anthropic.claude-opus-4-8` et un compte en formule payante.

## Ce qui part chez Amazon, et le coût

Les données envoyées ne changent pas : les textes, les questions et les 4 passages retenus.

La rédaction se fait dans les régions européennes du profil : Irlande, Francfort, Stockholm, Milan, Espagne et Paris.

Coût, déduit des crédits gratuits : de l'ordre d'un quart à un demi-centime de dollar par question, raisonnement
compris. Le raisonnement est facturé comme du texte produit. Titan reste négligeable.

## Droits AWS, à ajouter par l'utilisateur dans la console

Ajouter à `Pechel-rag` le droit `bedrock:InvokeModel` sur deux ressources :
- le profil : `arn:aws:bedrock:eu-west-1:*:inference-profile/eu.amazon.nova-2-lite-v1:0` ;
- le modèle dans chaque région du profil : `arn:aws:bedrock:eu-*::foundation-model/amazon.nova-2-lite-v1:0`.

Le reste des droits :
- la politique `marketplace-premier-appel` peut être supprimée ;
- `bedrock-mantle:CreateInference` ne sert plus tant que Claude n'est pas réglé.

## Site, guide et commentaires

- Site : le commentaire de `src/service/assistant.js` (« rédaction par Claude ») devient neutre. Rien d'autre sur le
  site ne nomme Claude.
- `GUIDE_FRONTEND.md`, partie 18 : à mettre à jour.
  - Les explications : comment il répond, réglages, configuration AWS, ce qui part chez Amazon, coût.
  - La liste de contrôle du premier essai.
- Commentaires du serveur : `LlmService`, `RagPipelineService`, `FauxLlmService`, `PanneBedrock` et
  `application.properties`.

## Tests et vérification

- `NovaLlmServiceTest`, avec un faux point d'accès local comme `BedrockLlmServiceTest`. Il couvre :
  - la demande envoyée : consignes, message, raisonnement selon l'effort, aucune limite de jetons ;
  - les blocs de raisonnement ignorés et la réponse vide ;
  - le refus et le repli ;
  - les pannes : accès refusé, identifiants refusés, modèle inconnu, trop de demandes, panne retentée une seule fois ;
  - les réglages invalides : effort, modèle vide, modèle non pris en charge, repli d'une autre famille.
- Un test de l'aiguillage : Claude pour `anthropic.…`, Nova pour `eu.amazon.nova-…`.
- Les tests de Claude restent verts.
- La suite complète du serveur passe, ainsi qu'ESLint, Prettier et Vitest pour le fichier du site.
- Aucun appel à AWS pendant ces vérifications.
- Ensuite, un seul appel réel à Nova 2 Lite, payé par les crédits. Il a lieu seulement avec l'accord de l'utilisateur,
  et après l'ajout du droit IAM.

## Laissé à l'exécutant

Les noms internes, la forme des tests et le phrasé exact des commentaires.
