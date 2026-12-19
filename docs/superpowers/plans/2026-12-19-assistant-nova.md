# Assistant : Amazon Nova 2 Lite — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** l'assistant rédige ses réponses avec Amazon Nova 2 Lite (profil `eu.amazon.nova-2-lite-v1:0`) au lieu de
Claude, sans perdre le code de Claude.

**Architecture :**
- une classe `NovaLlmService` implémente `LlmService` avec l'API Converse du SDK AWS ;
- une configuration `AiguillageLlm` crée l'unique `LlmService` quand `app.rag.provider=bedrock` : `anthropic.…` va à
  `BedrockLlmService` (inchangé hors de son enregistrement), tout autre identifiant à `NovaLlmService` ;
- Titan, la recherche et le site ne changent pas.

**Tech Stack :** Java 21, Spring Boot 4.1.3, AWS SDK v2 2.48.4 (`bedrockruntime`, Converse), JUnit 5, faux point
d'accès HTTP local (`com.sun.net.httpserver.HttpServer`), Jackson 3 (`tools.jackson`).

**Spec :** `frontend-bancaire/docs/superpowers/specs/2026-12-19-assistant-nova-design.md`

## Global Constraints

- Aucun appel à AWS pendant les vérifications : faux point d'accès local, identifiants d'essai sans valeur.
- Toute erreur de réglage donne un 503 `ServiceIndisponibleException` commençant par « L'assistant n'est pas configuré : »
  et finissant par « Prévenez l'administrateur. ». Le serveur démarre toujours.
- Les messages de panne restent ceux de `PanneBedrock` (« L'assistant ne peut pas joindre Amazon Bedrock : … »).
- Réponse vide : « L'assistant n'a pas pu formuler de réponse : reformulez votre question. ». Refus : « L'assistant ne
  peut pas répondre à cette question. ». Ce sont les constantes `BedrockLlmService.REPONSE_VIDE` et `REFUS`.
- Délais : 60 s par tentative, 2 tentatives au plus.
- Réglages après : `app.rag.llm-model-id=eu.amazon.nova-2-lite-v1:0`, `app.rag.llm-fallback-model-id=` (vide),
  `app.rag.effort=low`. Les valeurs par défaut du code sont les mêmes.
- Raisonnement : `additionalModelRequestFields` = `{"reasoningConfig": {"type": "enabled", "maxReasoningEffort": "<effort>"}}`
  pour `low`, `medium` ou `high` ; rien si l'effort est vide. Jamais d'`inferenceConfig` (ni température ni limite de
  jetons).
- Refus du modèle : `stopReason` `content_filtered` ou `guardrail_intervened`.
- Le serveur n'est pas sous git, et le site est commité par l'utilisateur : aucun commit, aucune branche, aucun `git add`.
- Ne jamais écrire « banque » pour la SCE. Clés AWS jamais dans un fichier.
- Tests du serveur : `bash $S/outils/tester-srv4.sh <nom> [Classes]`, où `$S` est le scratchpad de la session.

## Review Focus

1. Réponse sans `output` ni `message` (par exemple `malformed_model_output`) : « reformulez votre question », sans
   NullPointerException. Test `uneReponseSansMessageDemandeDeReformuler`, tâche 1.
2. Coupure par `max_tokens` avec un texte partiel : on rend le texte reçu, comme pour Claude. Test
   `uneReponseCoupeeRendLeTexteRecu`, tâche 1.
3. Repli égal au modèle principal : pas de second appel. Test `unRepliIdentiqueNeRepartPas`, tâche 1.
4. Identifiant entouré d'espaces ou donné en ARN de profil : il est accepté. Tests `unIdentifiantAvecDesEspacesVaANova`
   (tâche 2) et `unArnDeProfilNovaEstAccepte` (tâche 1).
5. Effort `xhigh` hérité des réglages de Claude : 503 explicite, rien n'est envoyé. Test
   `unEffortDeClaudeEstUneErreurDeConfiguration`, tâche 1.

---

### Task 1 : NovaLlmService (API Converse)

**Files :**
- Create : `src/main/java/com/example/demo/rag/NovaLlmService.java`
- Test : `src/test/java/com/example/demo/rag/NovaLlmServiceTest.java`

**Interfaces :**
- Consumes : `LlmService.repondre(String consignes, String demande)`, `PanneBedrock.traduire(Throwable, String, String)`,
  `BedrockLlmService.REPONSE_VIDE` et `REFUS`.
- Produces :
  - `public NovaLlmService(String region, String modele, String modeleRepli, String effort)` : client réel,
    identifiants par défaut ;
  - `NovaLlmService(URI pointAcces, AwsCredentialsProvider identifiants, String region, String modele, String modeleRepli, String effort)` :
    pour les tests, même délai et mêmes tentatives ;
  - `static boolean estNova(String modele)` : vrai si l'identifiant contient `amazon.nova` ;
  - `@PreDestroy public void fermer()`.

- [ ] **Step 1 : écrire les tests qui échouent.**

Le faux point d'accès suit `BedrockLlmServiceTest`. Il note le chemin décodé (`/model/<id>/converse`) et le corps
JSON de chaque demande, et rend les réponses prévues (statut, corps, en-tête `x-amzn-ErrorType`). Le service d'essai est
`new NovaLlmService(URI.create("http://127.0.0.1:" + port), StaticCredentialsProvider.create(AwsBasicCredentials.create("essai", "essai")), "eu-west-1", MODELE, REPLI, effort)`,
avec `MODELE = "eu.amazon.nova-2-lite-v1:0"` et `REPLI = "eu.amazon.nova-pro-v1:0"`.

Une réponse Converse :
`{"output":{"message":{"role":"assistant","content":[{"reasoningContent":{"reasoningText":{"text":"[REDACTED]"}}},{"text":"…"}]}},"stopReason":"end_turn","usage":{"inputTokens":12,"outputTokens":7,"totalTokens":19},"metrics":{"latencyMs":42}}`.

| Test | Prévu | Vérifié |
|---|---|---|
| `laDemandeSuitLesReglagesDeNova` | 200, texte | chemin `/model/eu.amazon.nova-2-lite-v1:0/converse` ; `system[0].text` = consignes ; `messages[0].role` = `user` ; `messages[0].content[0].text` = demande ; `additionalModelRequestFields.reasoningConfig` = `{type: enabled, maxReasoningEffort: low}` ; pas d'`inferenceConfig` |
| `unEffortVideEteintLeRaisonnement` | effort `""` | pas d'`additionalModelRequestFields` |
| `leRaisonnementEstIgnoreEtLesTextesMisBoutABout` | textes « Le client fournit » et « sa carte d'identité. » | « Le client fournit sa carte d'identité. » |
| `uneReponseVideDemandeDeReformuler` | contenu sans texte | `REPONSE_VIDE` |
| `uneReponseSansMessageDemandeDeReformuler` | `{"stopReason":"malformed_model_output", "usage":…}` sans `output` | `REPONSE_VIDE` |
| `uneReponseCoupeeRendLeTexteRecu` | `max_tokens`, texte « Début » | « Début » |
| `unRefusRepartUneFoisVersLeModeleDeRepli` | `content_filtered`, puis 200 | réponse du repli ; second chemin avec `eu.amazon.nova-pro-v1:0` ; même demande |
| `unBlocageParGardeFouCompteCommeUnRefus` | `guardrail_intervened` deux fois | `REFUS`, 2 demandes |
| `sansModeleDeRepliUnRefusNeRepartPas` | repli `""` | `REFUS`, 1 demande |
| `unRepliIdentiqueNeRepartPas` | repli = modèle | `REFUS`, 1 demande |
| `unAccesRefuseNommeLeModele` | 403 `AccessDeniedException` « …not available for this account… » | `PANNE + "le compte AWS n'a pas accès au modèle eu.amazon.nova-2-lite-v1:0. Prévenez l'administrateur."` |
| `desIdentifiantsRefusesSontSignales` | 403 `UnrecognizedClientException` « The security token included in the request is invalid. » | « …n'a pas d'identifiants AWS valides… » |
| `unModeleInconnuNommeLaRegion` | 400 `ValidationException` « The provided model identifier is invalid. » | « …le modèle … est introuvable dans la région eu-west-1… » |
| `tropDeDemandesInviteAReessayer` | 429 `ThrottlingException` deux fois | « …trop de demandes en même temps, réessayez dans un instant. » |
| `unePanneDuServiceEstRetenteeUneSeuleFois` | 500 `InternalServerException` deux fois | « …le service ne répond pas… », 2 demandes |
| `sansIdentifiantsAwsLaPanneEstExpliquee` | identifiants qui lèvent `SdkClientException` « Unable to load credentials… » | « …identifiants AWS valides… », 0 demande |
| `unModeleVideEstUneErreurDeConfiguration` | modèle `""` | message contenant `app.rag.llm-model-id`, 0 demande |
| `unModeleQuiNEstPasNovaEstRefuse` | `mistral.ministral-3-8b-instruct` | message contenant « n'est pas pris en charge » et `anthropic.`, 0 demande |
| `unRepliQuiNEstPasNovaEstRefuse` | repli `anthropic.claude-opus-4-8` | message contenant `app.rag.llm-fallback-model-id`, 0 demande |
| `unEffortDeClaudeEstUneErreurDeConfiguration` | effort `xhigh` | message contenant `app.rag.effort` et « low, medium ou high », 0 demande |
| `unArnDeProfilNovaEstAccepte` | modèle `arn:aws:bedrock:eu-west-1:123456789012:inference-profile/eu.amazon.nova-2-lite-v1:0` | réponse rendue |

- [ ] **Step 2 : les lancer.** `bash $S/outils/tester-srv4.sh nova-rouge NovaLlmServiceTest`. Attendu : COMPILATION
  ERROR, `NovaLlmService` n'existant pas encore.
- [ ] **Step 3 : écrire `NovaLlmService`.**
  - Client : `BedrockRuntimeClient.builder()`, avec `.region(Region.of(region))` et `.credentialsProvider(identifiants)`.
  - Réglages du client : `.overrideConfiguration(c -> c.apiCallAttemptTimeout(Duration.ofSeconds(60)).retryStrategy(r -> r.maxAttempts(2)))`,
    plus `.endpointOverride(pointAcces)` si ce point d'accès n'est pas nul.
  - Les réglages sont rognés. Ils sont vérifiés avant tout envoi, dans cet ordre : modèle vide, modèle non Nova, repli
    non Nova, effort.
  - Le raisonnement est construit avec `Document.mapBuilder()`. Les erreurs `SdkException` passent par
    `PanneBedrock.traduire(e, modeleChoisi, region)`.
  - La réponse est formée des seuls blocs `text()` non nuls.
- [ ] **Step 4 : les relancer.** `bash $S/outils/tester-srv4.sh nova-vert NovaLlmServiceTest`. Attendu : Tests run: 21,
  Failures: 0, Errors: 0, BUILD SUCCESS.

### Task 2 : aiguillage, réglages par défaut

**Files :**
- Create : `src/main/java/com/example/demo/rag/AiguillageLlm.java`
- Modify : `src/main/java/com/example/demo/rag/BedrockLlmService.java` : retirer `@Service`,
  `@ConditionalOnBooleanProperty`, `@ConditionalOnProperty`, `@Autowired` et les `@Value`. Le constructeur public à
  quatre chaînes reste, et la javadoc dit qui le crée.
- Modify : `src/main/resources/application.properties`, lignes 85 à 95 (commentaires et trois valeurs) ;
  `src/main/resources/META-INF/additional-spring-configuration-metadata.json` (`llm-model-id`, `llm-fallback-model-id`,
  `effort`).
- Test : `src/test/java/com/example/demo/rag/AiguillageLlmTest.java`

**Interfaces :**
- Consumes : les deux constructeurs publics à quatre chaînes (`BedrockLlmService`, `NovaLlmService`).
- Produces : `@Configuration(proxyBeanMethods = false) AiguillageLlm`, conditionnée comme l'était `BedrockLlmService`.
  - `@Bean LlmService llmService(...)` lit `app.aws.region:eu-west-1`, `app.rag.llm-model-id:eu.amazon.nova-2-lite-v1:0`,
    `app.rag.llm-fallback-model-id:` et `app.rag.effort:low` ;
  - `static LlmService choisir(String region, String modele, String modeleRepli, String effort)` : `anthropic.` en tête
    de l'identifiant rogné va à Claude, sinon à Nova.

- [ ] **Step 1 : écrire les tests qui échouent** (`AiguillageLlmTest`) :
  - `unModeleClaudeVaAuKitDAnthropic` : `choisir("eu-west-1", "anthropic.claude-opus-4-8", "", "medium")` est une
    instance de `BedrockLlmService` ;
  - `unModeleNovaVaAConverse` : `choisir(..., "eu.amazon.nova-2-lite-v1:0", "", "low")` est une instance de
    `NovaLlmService` ;
  - `unIdentifiantAvecDesEspacesVaANova` : `"  eu.amazon.nova-2-lite-v1:0  "` est une instance de `NovaLlmService`, et
    `"  anthropic.claude-opus-4-8 "` une instance de `BedrockLlmService` ;
  - `parDefautLeServeurPrendNova` : `ApplicationContextRunner` avec `AiguillageLlm` et `app.rag.actif=true`, sans autre
    réglage. Un seul `LlmService`, de type `NovaLlmService` ;
  - `leFauxBedrockNePassePasParLAiguillage` : `app.rag.provider=essai` ne donne aucun `LlmService` ;
  - `unAssistantEteintNeCreeRien` : `app.rag.actif=false` ne donne aucun `LlmService`.

  Chaque service créé est fermé (`fermer()`) à la fin du test.
- [ ] **Step 2 : les lancer.** `bash $S/outils/tester-srv4.sh aiguillage-rouge AiguillageLlmTest`. Attendu :
  COMPILATION ERROR, `AiguillageLlm` n'existant pas encore.
- [ ] **Step 3 : écrire `AiguillageLlm`**, alléger `BedrockLlmService`, mettre à jour les réglages et leur description.
- [ ] **Step 4 : les relancer**, avec les tests voisins.
  `bash $S/outils/tester-srv4.sh aiguillage-vert AiguillageLlmTest,NovaLlmServiceTest,BedrockLlmServiceTest,RagIndisponibleTest,FauxBedrockTest,RagPipelineServiceTest`.
  Attendu : BUILD SUCCESS, 0 échec.

### Task 3 : commentaires, guide, site, vérification complète

**Files :**
- Modify, commentaires seulement :
  - `src/main/java/com/example/demo/rag/LlmService.java`, `RagPipelineService.java` (javadoc), `PanneBedrock.java`
    (lignes 18 et 97) ;
  - `FauxLlmService.java`, dont le journal dira « les réponses ne viennent d'aucun modèle » ;
  - `frontend-bancaire/src/service/assistant.js`, ligne 10.
- Modify : `GUIDE_FRONTEND.md`, partie 18 :
  - comment il répond, refus, réglages invalides, délais ;
  - tableau des réglages, configuration AWS (droit IAM de Nova, Marketplace inutile), ce qui part chez Amazon (régions
    de l'UE), coût ;
  - liste de contrôle du premier essai.

- [ ] **Step 1 : faire les modifications.** Aucune mention de Claude ne doit rester là où c'est Nova qui répond.
  Vérification : la recherche de `Claude` dans `src/main` et `frontend-bancaire/src` ne garde que les passages qui
  décrivent l'option Claude.
- [ ] **Step 2 : lancer la suite complète du serveur.** `bash $S/outils/tester-srv4.sh nova-fin`. Attendu : 459 + 21 + 6
  = 486 tests, 0 échec, BUILD SUCCESS.
- [ ] **Step 3 : vérifier le site.** Dans `frontend-bancaire` :
  - `npx eslint src/service/assistant.js` et `npx prettier --check src/service/assistant.js` : propres ;
  - `npx vitest run src/service --maxWorkers=2 --minWorkers=1` : vert.
- [ ] **Step 4 : relire les marques de VS Code** sur les fichiers touchés : aucune nouvelle, avertissements compris.

## Après le plan, avec l'accord de l'utilisateur

1. L'utilisateur ajoute le droit IAM de Nova à `Pechel-rag`.
2. Un seul appel réel à Nova 2 Lite (programme du scratchpad, comme le premier appel), payé par les crédits. Sorties
   masquées.
