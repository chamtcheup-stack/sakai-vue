# Assistant RAG — plan d'implémentation

> Exécution en ligne (superpowers:executing-plans), sans sous-agent, relue par moi. Les cases `- [ ]` servent au suivi.
> Le serveur n'est pas sous git et l'utilisateur fait lui-même les commits : aucun commit dans ce plan ; le suivi est dans
> `scratchpad/rag/progress.md`.

**But :** rendre l'assistant prêt à l'emploi : textes internes gérés par l'administrateur, questions posées par le
personnel, réponses rédigées par Claude Opus 5.5 sur Amazon Bedrock, pannes affichées en clair.

**Architecture :** le module `rag` existant garde son découpage (800/100), sa recherche cosinus en Java et Titan V2 pour
les vecteurs. La rédaction passe de l'API Converse au kit Java d'Anthropic (`BedrockMantleBackend`). Une table
`textes_assistant` (V7) garde les textes ; leurs passages restent dans `chunks_documents`. Un faux Bedrock
(`app.rag.provider=essai`) sert aux tests et aux parcours. Le site gagne une page « Assistant ».

**Pile :** Spring Boot 4.1.2, Java 21, `com.anthropic:anthropic-java` et `anthropic-java-bedrock` **3.24.0** (dernière
version, celle de la documentation d'Anthropic ; dépendances alignées sur le projet : Jackson 2.21.7, AWS SDK 2.48.4),
Vue 3.5, PrimeVue 4.5, Vitest 2.1.

**Spec :** `frontend-bancaire/docs/superpowers/specs/2026-12-09-assistant-rag-design.md` (implémentation demandée le
2026-12-14 et le 2026-12-17 : vaut accord).

## Global Constraints

- Aucune clé AWS dans un fichier du projet, un test ou la conversation ; jamais la demander.
- Aucun appel à Amazon Bedrock pendant les essais : faux Bedrock, ou faux serveur HTTP local (127.0.0.1) pour le kit.
- Ne pas toucher à sce_db ; V7 s'applique au prochain démarrage fait par l'utilisateur.
- Contrôleurs → services seulement ; textes au « vous » ; réponse affichée en texte (jamais `v-html`).
- Réglages : `app.rag.llm-model-id=anthropic.claude-opus-5-5`, `app.rag.llm-fallback-model-id=anthropic.claude-opus-4-8`,
  `app.rag.effort=medium`, `max_tokens` 16 000, délai 60 s, 1 nouvelle tentative, ni température ni réglage de réflexion.
- Limites : question 1 000 caractères, titre 255, texte 100 000 ; 4 passages par question ; délais du site 150 s
  (question) et 300 s (enregistrement d'un texte).
- Messages exacts de la spec (réponse vide, refus, aucune source, pannes, liste vide, confirmation de suppression).
- Tests Vitest avec `--maxWorkers=2 --minWorkers=1` ; tests serveur dans la copie `scratchpad/srv4` (`tester-srv4.sh`).

## Review Focus

1. Titre en double qui ne diffère que par la casse ou des espaces autour → 400 sur `titre`, rien d'écrit.
2. Bedrock en panne pendant l'enregistrement d'un texte → 503 et aucune écriture (ni texte ni passage).
3. Passages orphelins laissés par l'ancien `POST /api/rag/indexer` → jamais cités (seuls les passages d'un texte existant comptent).
4. Réponse d'Opus 5.5 qui commence par un bloc de réflexion → seul le texte est rendu ; réponse vide → message dédié.
5. Route permise appelée avec un corps illisible ou un identifiant inconnu → 400 ou 404, jamais 500 (matrice des droits).

---

### Task 1 : rédaction par le kit d'Anthropic et pannes en clair

**Files :** `pom.xml` ; `rag/LlmService.java`, `rag/BedrockLlmService.java`, `rag/BedrockEmbeddingService.java`,
`rag/PanneBedrock.java` (nouveau), `rag/RagPipelineService.java` (appel seulement) ; tests `rag/BedrockLlmServiceTest.java`,
`rag/PanneBedrockTest.java`, `rag/RagIndisponibleTest.java`.

**Interfaces :**
- Produit : `LlmService.repondre(String consignes, String demande) : String`.
- Produit : `PanneBedrock.exception(Raison, String modele, String region, Throwable) : ServiceIndisponibleException`,
  `PanneBedrock.raison(Throwable) : Raison` (`IDENTIFIANTS, ACCES_MODELE, MODELE_INTROUVABLE, TROP_DE_DEMANDES, AUTRE`).
- Produit : `BedrockLlmService(String region, String modele, String modeleRepli, String effort)` (Spring) et
  `BedrockLlmService(BedrockMantleBackend, String region, String modele, String modeleRepli, String effort)` (tests).

- [ ] Écrire `BedrockLlmServiceTest` contre un `HttpServer` local (backend `baseUrl` + identifiants statiques d'essai) :
  corps envoyé (`model`, `max_tokens` 16000, `system`, `output_config.effort`="medium", ni `temperature` ni `thinking`) ;
  réflexion puis texte → texte seul ; texte vide → « L'assistant n'a pas pu formuler de réponse : reformulez votre
  question. » ; refus → une seconde demande vers `anthropic.claude-opus-4-8`, son texte rendu ; double refus →
  « L'assistant ne peut pas répondre à cette question. » ; 403, 404, 429 → messages de la spec ; identifiants
  introuvables → « … le serveur n'a pas d'identifiants AWS valides. Prévenez l'administrateur. ».
- [ ] Écrire `PanneBedrockTest` (exceptions AWS : 403 AccessDenied, 403 jeton invalide, 404, 429 Throttling,
  `SdkClientException` d'identifiants, réseau) et adapter `RagIndisponibleTest` (modèle vide → 503 qui nomme
  `app.rag.llm-model-id`). Les voir échouer (compilation).
- [ ] `pom.xml` : propriété `anthropic.version` 3.24.0, les deux artefacts.
- [ ] Implémenter `PanneBedrock`, réécrire `BedrockLlmService` (client `AnthropicOkHttpClient` + `BedrockMantleBackend`
  région `app.aws.region`, `DefaultCredentialsProvider`, délai 60 s, `maxRetries(1)`), brancher les pannes de
  `BedrockEmbeddingService` sur `PanneBedrock`, adapter l'appel de `RagPipelineService`.
- [ ] `tester-srv4.sh t1 BedrockLlmServiceTest,PanneBedrockTest,RagIndisponibleTest` → vert.

### Task 2 : faux Bedrock pour les essais

**Files :** `rag/FauxEmbeddingService.java`, `rag/FauxLlmService.java` (nouveaux, `app.rag.provider=essai`) ; test
`rag/FauxBedrockTest.java`.

**Interfaces :** produit deux beans `EmbeddingService` et `LlmService` actifs seulement avec `app.rag.actif=true` et
`app.rag.provider=essai`. Vecteurs : sac de mots (minuscules, mots de 3 lettres et plus, sans accents) haché sur
`app.rag.dimensions` (512), normalisé. Rédaction : « Réponse d'essai (faux Bedrock) à la question : <question> ».

- [ ] Test : même texte → même vecteur ; textes qui partagent des mots plus proches que des textes sans mot commun ;
  la rédaction reprend la question.
- [ ] Implémenter ; `tester-srv4.sh t2 FauxBedrockTest` → vert.

### Task 3 : textes de l'assistant

**Files :** `db/migration/commun/V7__textes_assistant.sql` ; `rag/TexteAssistant.java`, `rag/TexteAssistantRepository.java`,
`rag/TexteAssistantService.java` (nouveaux) ; `rag/ChunkDocumentRepository.java` ; `exception/RessourceNonTrouveeException.java`
(constructeur avec message) ; `exception/GlobalExceptionHandler.java` (`uk_textes_assistant_titre`) ;
`service/AuditService.java` (`{"TEXTE", "textes_assistant"}`) ; test `rag/TexteAssistantServiceTest.java`.

**Interfaces :**
- `TexteAssistantService.lister() : List<TexteResume>`, `lire(Long) : TexteDetail`, `creer(SaisieTexte) : TexteResume`,
  `modifier(Long, SaisieTexte) : TexteResume`, `supprimer(Long) : void`.
- `record SaisieTexte(String titre, String texte)`, `record TexteResume(Long idTexte, String titre, LocalDateTime dateMiseAJour, long nombrePassages)`,
  `record TexteDetail(Long idTexte, String titre, LocalDateTime dateMiseAJour, long nombrePassages, String texte)`.
- `ChunkDocumentRepository.passagesDesTextes() : List<ChunkDocument>`, `nombresDePassages() : List<Object[]>`,
  `countByIdDocument(Long) : long`.
- Passages numérotés à partir de 1.

- [ ] Tests unitaires (Mockito) : titre/texte vides ou trop longs → 400 sur leur champ ; doublon insensible à la casse et
  aux espaces → « Un autre texte porte déjà ce titre. » ; panne de vecteurs → 503 et aucun `save` ; modification →
  anciens passages effacés puis remplacés ; suppression → passages puis texte ; inconnu → 404 « Texte introuvable ».
- [ ] V7 (identité, titre unique nommé `uk_textes_assistant_titre`, `texte` TEXT, `date_mise_a_jour` timestamp) ;
  entité ; dépôts ; service (vecteurs calculés hors transaction, écriture dans un `TransactionTemplate`, `@Audite`
  CREATION/MODIFICATION/SUPPRESSION_TEXTE_ASSISTANT).
- [ ] `tester-srv4.sh t3 TexteAssistantServiceTest` → vert.

### Task 4 : questions, routes et droits

**Files :** `rag/RagPipelineService.java`, `rag/RagController.java` ; `security/UtilisateurAutorise.java`
(`GERER_ASSISTANT`, ROLE_ADMIN), `security/SecurityConfig.java` ; `application.properties`,
`META-INF/additional-spring-configuration-metadata.json` ; tests `integration/ApplicationSurH2.java`
(`app.rag.actif=true`, `app.rag.provider=essai`), `integration/MatriceDroitsIntegrationTest.java`,
`integration/AssistantIntegrationTest.java`, `rag/RagPipelineServiceTest.java`.

**Interfaces :**
- `RagPipelineService.repondre(String question) : ReponseRag` ; `record SourceCitee(String titre, Integer numero, double score, String extrait)`.
- Routes : `POST /api/rag/question` (CONSULTER_DOCUMENTS) ; `GET|POST /api/rag/textes`, `GET|PUT|DELETE /api/rag/textes/{id}`
  (GERER_ASSISTANT) ; `POST /api/rag/indexer` supprimée.

- [ ] Tests : question vide ou de plus de 1 000 caractères → 400 sur `question` ; aucun texte → message de la spec sans
  appel au modèle ; passages orphelins ignorés ; sources dans l'ordre avec leur extrait ; consignes de la spec envoyées ;
  parcours HTTP complet (création 201, liste, lecture, doublon 400, modification, question 200, suppression 204 puis
  404, audit) ; matrice : question → ADMIN, ENG, SEC ; textes → ADMIN.
- [ ] Implémenter ; réglages et métadonnées ; `tester-srv4.sh t4` (suite complète) → vert.

### Task 5 : page « Assistant » du site

**Files :** `src/service/assistant.js` (+ spec) ; `src/views/Assistant.vue` (+ spec) ; `src/components/assistant/QuestionAssistant.vue`,
`TextesAssistant.vue`, `FormulaireTexte.vue` ; `src/navigation.js` (+ spec), `src/router/index.js`.

**Interfaces :** `poserQuestion(question)`, `listerTextes()`, `lireTexte(id)`, `enregistrerTexte(id|null, saisie)`,
`supprimerTexte(id)`, `messageAssistant(erreur)` ; constantes `DELAI_QUESTION` 150 000, `DELAI_ANALYSE` 300 000,
`QUESTION_MAX` 1000, `TITRE_MAX` 255, `TEXTE_MAX` 100 000. Page `assistant` (`/assistant`, « Assistant »,
`pi pi-comments`, `CONSULTER_DOCUMENTS`, section `quotidien` après Documents, hors `ORDRE_ACCUEIL`).

- [ ] Specs d'abord : délais envoyés ; question vide bloquée sur place ; réponse et sources (extrait déplié sur demande,
  score non affiché) ; 400 sous le champ ; 503 au-dessus de la réponse ; 404 → « L'assistant n'est pas activé sur le
  serveur. Prévenez l'administrateur. » ; onglet des textes pour `GERER_ASSISTANT` seulement ; liste vide ; ajout,
  modification, suppression après confirmation ; menu : Finances sans « Assistant ».
- [ ] Implémenter ; Vitest, eslint, prettier, build → sans avertissement.

### Task 6 : documentation et vérification finale

- [ ] `GUIDE_FRONTEND.md` : partie 3 (droit `GERER_ASSISTANT`), partie 12 (page Assistant), nouvelle partie 18
  (assistant, configuration AWS, coût, ce qui part chez Amazon, liste de contrôle du premier essai réel).
- [ ] Suite serveur complète dans `srv4` ; Vitest complet ; parcours Edge (bureau et téléphone) sur une copie jetable
  avec le faux Bedrock : l'admin ajoute deux textes, en modifie un, en supprime un ; le Secrétariat pose une question ;
  question vide ; 503 simulé ; Finances sans « Assistant » ; console sans erreur.
- [ ] Relecture complète de mon diff (pas de sous-agent : demande de l'utilisateur) ; mémoire mise à jour.
