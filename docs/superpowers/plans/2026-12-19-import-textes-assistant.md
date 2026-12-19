# Importer des textes de l'assistant depuis des fichiers — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un bouton « Importer des fichiers » dans Assistant › Textes de l'assistant, qui ajoute un texte par fichier
`.md` ou `.txt`, avec un aperçu avant l'envoi et un bilan après.

**Architecture:** le site seul. Un module de service lit les fichiers (FileReader, décodage UTF-8 strict) et prépare
titre et texte ; une fenêtre montre l'aperçu, puis envoie chaque texte prêt par la fonction existante
`enregistrerTexte(null, …)` (`POST /api/rag/textes`), l'un après l'autre. Le serveur ne change pas et reste le seul juge.

**Tech Stack:** Vue 3 (`<script setup>`), PrimeVue 4 (Dialog, Button, Message), Vitest 2 + jsdom 25 + @vue/test-utils,
faux serveur des tests (`@/essais/fauxServeur`).

**Spec:** `frontend-bancaire/docs/superpowers/specs/2026-12-19-import-textes-assistant-design.md`

## Global Constraints

- Le serveur ne change pas. Ses limites : titre obligatoire, 255 caractères au plus, unique sans tenir compte de la
  casse ni des espaces autour ; texte obligatoire, 100 000 caractères au plus ; refus « Un autre texte porte déjà ce
  titre. » (400, `champs.titre`).
- Formats : `.md` et `.txt` seulement, en UTF-8. PDF, Word et le reste : refusés dans l'aperçu.
- Titre : la première ligne « # … » ; le reste du fichier est le texte. Sans cette ligne : le nom du fichier sans son
  extension.
- Un titre déjà pris n'est jamais remplacé.
- Envoi l'un après l'autre ; un refus du serveur (400 ou 409) est noté et l'import continue ; tout autre échec arrête
  l'import, et les fichiers restants sont « Non envoyé ».
- Textes de l'interface en français, au « vous », apostrophe typographique (’) comme le reste du site ; jamais le mot
  « banque » (`src/vocabulaire.spec.js`).
- Un état s'affiche toujours avec une icône et un libellé : composant `Statut` (`niveau` : bon, attention, critique,
  neutre…).
- Aucun appel à AWS pendant les vérifications : faux serveur des tests, puis serveur avec `app.rag.provider=essai`.
- Pas de branche ni de commit : l'utilisateur commite lui-même.
- Vitest sur ce poste : `--maxWorkers=2 --minWorkers=1` (mémoire faible).
- Ne pas modifier `src/assets` (sous-module).

## Review Focus

1. Un fichier enregistré par le Bloc-notes en ANSI (Windows-1252) : refusé dans l'aperçu (« Accents illisibles… »),
   jamais envoyé — tests `refuse des accents illisibles…` (tâche 1) et `signale avant l’envoi…` (tâche 2).
2. Un titre pris entre l'aperçu et l'envoi, ou en double dans la sélection : signalé avant, et sinon refusé par le
   serveur pour ce fichier seul — tests `garde l’ordre et signale…` (tâche 1) et `note un refus du serveur…` (tâche 2).
3. Une panne (Amazon, serveur arrêté, session expirée) au milieu de l'import : arrêt, fichiers restants « Non envoyé »,
   message en haut de la fenêtre — test `note un refus du serveur…` (tâche 2).
4. Fermer la fenêtre pendant l'import (croix, Échap, Annuler) : impossible — test `importe des fichiers…` (tâche 2).
5. Choisir d'autres fichiers après un import, ou rouvrir la fenêtre : l'aperçu repart de la nouvelle sélection, sans
   l'ancien bilan — test `importe des fichiers…` (tâche 2).

---

### Task 1: lecture et préparation des fichiers

**Files:**
- Create: `frontend-bancaire/src/service/importTextes.js`
- Test: `frontend-bancaire/src/service/importTextes.spec.js`

**Interfaces:**
- Consumes: `verifierTexte({ titre, texte })`, `TEXTE_MAX` de `@/service/assistant`.
- Produces :
  - `ACCEPTE_TEXTE = '.md,.txt'` (pour l'attribut `accept`) ;
  - messages exportés : `FORMAT_REFUSE = 'Format non pris en charge : .md ou .txt seulement.'`,
    `PAS_UTF8 = 'Accents illisibles : enregistrez le fichier en UTF-8.'`, `FICHIER_VIDE = 'Le fichier est vide.'`,
    `TITRE_EN_DOUBLE = 'Titre en double dans les fichiers choisis.'`, `TITRE_PRIS = 'Un autre texte porte déjà ce titre.'` ;
  - `preparerTexte(nomFichier: string, contenu: string) → { titre, texte }` ;
  - `lireFichier(fichier: File) → Promise<{ nom, titre, texte, probleme }>` (`probleme` : `''` si le fichier est prêt) ;
  - `lireFichiers(fichiers: File[], titresExistants: string[] = []) → Promise<Array<{ nom, titre, texte, probleme }>>`,
    dans l'ordre des fichiers.

- [ ] **Step 1: écrire les tests qui échouent** (`src/service/importTextes.spec.js`)

```js
const fichier = (nom, contenu) => new File([contenu], nom); // contenu : texte (UTF-8) ou Uint8Array

describe('preparerTexte', () => {
    it('prend le titre sur la première ligne « # … » et le reste comme texte', () => {
        expect(preparerTexte('01-produits.md', '# Les produits de prêt de la SCE\n\nCrédit immobilier : 8,5 %.\n')).toEqual({ titre: 'Les produits de prêt de la SCE', texte: 'Crédit immobilier : 8,5 %.' });
    });
    it('lit les fins de ligne Windows, ignore le BOM et les lignes vides du début', () => {
        expect(preparerTexte('a.md', '\uFEFF\r\n# Titre\r\nLigne 1\r\nLigne 2\r\n')).toEqual({ titre: 'Titre', texte: 'Ligne 1\nLigne 2' });
    });
    it('sans ligne « # … », prend le nom du fichier sans son extension', () => {
        expect(preparerTexte('notes.de.service.txt', 'Les agences ouvrent à 8 h.')).toEqual({ titre: 'notes.de.service', texte: 'Les agences ouvrent à 8 h.' });
    });
    it('un intertitre « ## » n’est pas le titre', () => {
        expect(preparerTexte('guide.md', '## Horaires\nDe 8 h à 15 h 30.')).toEqual({ titre: 'guide', texte: '## Horaires\nDe 8 h à 15 h 30.' });
    });
});

describe('lireFichier', () => {
    it('lit un fichier UTF-8 prêt à envoyer', async () => {
        expect(await lireFichier(fichier('10-agences.md', '# Les agences de la SCE\nDouala et Yaoundé.'))).toEqual({ nom: '10-agences.md', titre: 'Les agences de la SCE', texte: 'Douala et Yaoundé.', probleme: '' });
    });
    it('refuse un autre format sans le lire ; l’extension se lit sans tenir compte de la casse', async () => {
        expect((await lireFichier(fichier('rapport.pdf', '%PDF-1.7'))).probleme).toBe(FORMAT_REFUSE);
        expect((await lireFichier(fichier('NOTES.TXT', 'Texte.'))).probleme).toBe('');
    });
    it('refuse des accents illisibles (fichier qui n’est pas en UTF-8)', async () => {
        // « Déjà » enregistré en Windows-1252
        expect((await lireFichier(fichier('ancien.txt', new Uint8Array([0x44, 0xe9, 0x6a, 0xe0])))).probleme).toBe(PAS_UTF8);
    });
    it('refuse un fichier vide, ou sans texte sous son titre', async () => {
        expect((await lireFichier(fichier('vide.md', '  \n'))).probleme).toBe(FICHIER_VIDE);
        expect((await lireFichier(fichier('titre-seul.md', '# Titre seul\n'))).probleme).toBe('Le texte est obligatoire.');
    });
    it('refuse un texte de plus de 100 000 caractères, même très gros, et un titre de plus de 255', async () => {
        expect((await lireFichier(fichier('long.txt', 'x'.repeat(100_001)))).probleme).toBe('Le texte fait 100 000 caractères au plus.');
        expect((await lireFichier(fichier('enorme.txt', 'x'.repeat(400_001)))).probleme).toBe('Le texte fait 100 000 caractères au plus.');
        expect((await lireFichier(fichier('titre.md', `# ${'T'.repeat(256)}\nTexte.`))).probleme).toBe('Le titre fait 255 caractères au plus.');
    });
});

describe('lireFichiers', () => {
    it('garde l’ordre et signale les titres déjà pris ou en double, sans tenir compte de la casse ni des espaces', async () => {
        const lus = await lireFichiers([fichier('a.md', '# Procédure prêt\nA.'), fichier('b.md', '# Horaires\nB.'), fichier('c.md', '#  HORAIRES \nC.'), fichier('d.pdf', 'x')], ['procédure prêt']);
        expect(lus.map((f) => [f.nom, f.probleme])).toEqual([
            ['a.md', TITRE_PRIS],
            ['b.md', ''],
            ['c.md', TITRE_EN_DOUBLE],
            ['d.pdf', FORMAT_REFUSE]
        ]);
    });
});
```

- [ ] **Step 2: les lancer pour les voir échouer**

Run (dans `frontend-bancaire`) : `npx vitest run src/service/importTextes.spec.js --maxWorkers=2 --minWorkers=1`
Expected: FAIL, le module `./importTextes` est introuvable.

- [ ] **Step 3: écrire `src/service/importTextes.js`**

- `preparerTexte` : retirer un BOM de tête, ramener `\r\n` et `\r` à `\n`, sauter les lignes vides du début ; si la
  première ligne correspond à `/^#[ \t]+(.+)$/`, son texte (sans espaces autour) est le titre et le reste, sans espaces
  autour, le texte ; sinon le titre est le nom sans sa dernière extension et le texte est tout le contenu, sans espaces
  autour.
- `lireFichier`, dans cet ordre : extension hors `md`/`txt` → `FORMAT_REFUSE` ; `fichier.size > TEXTE_MAX * 4` →
  « Le texte fait 100 000 caractères au plus. » sans lire ; lecture des octets par `FileReader.readAsArrayBuffer`
  (jsdom n'a ni `File.text()` ni `File.arrayBuffer()`) ; `new TextDecoder('utf-8', { fatal: true })`, dont l'erreur
  donne `PAS_UTF8` ; contenu vide → `FICHIER_VIDE` ; sinon `preparerTexte`, puis la première erreur de
  `verifierTexte` (titre, puis texte). Un problème laisse `titre` et `texte` tels que lus (`''` si rien n'est lu).
- `lireFichiers` : lire dans l'ordre ; pour chaque fichier prêt, clé = titre sans espaces autour, en minuscules ; clé
  dans `titresExistants` (même mise en forme) → `TITRE_PRIS` ; déjà vue dans la sélection → `TITRE_EN_DOUBLE`.

- [ ] **Step 4: relancer**

Run: `npx vitest run src/service/importTextes.spec.js --maxWorkers=2 --minWorkers=1`
Expected: PASS, 10 tests.

- [ ] **Step 5: pas de commit** (l'utilisateur commite lui-même).

---

### Task 2: la fenêtre « Importer des fichiers » et son bouton

**Files:**
- Create: `frontend-bancaire/src/components/assistant/ImportTextes.vue`
- Modify: `frontend-bancaire/src/components/assistant/TextesAssistant.vue`
- Test: `frontend-bancaire/src/views/Assistant.spec.js` (bloc `describe('textes de l’assistant')`)

**Interfaces:**
- Consumes: tâche 1 (`ACCEPTE_TEXTE`, `lireFichiers`, les messages) ; `enregistrerTexte(null, { titre, texte })` et son
  délai de 300 s ; `ErreurApi` (`statut`, `message`, `champs`) ; `Champ`, `Statut`, `nombre`.
- Produces: `ImportTextes.vue`, `v-model:visible`, prop `titresExistants: string[]`, événement
  `importe({ ajoutes: number, total: number })` à la fin de chaque import, arrêté ou non (`total` : fichiers prêts au
  départ).

Repères pour les tests (à respecter dans le gabarit) : fenêtre d'en-tête « Importer des fichiers » ; champ
`#fichiers-textes` (`type="file"`, `multiple`, `accept` = `ACCEPTE_TEXTE`) dans un `Champ` « Fichiers » dont l'aide
contient « Ces textes partent chez Amazon Bedrock pour être analysés. » ; liste `#liste-import`, un `li` par fichier,
avec `.nom-fichier`, `.titre-fichier` (« — » sans titre) et `.etat-fichier` (un `Statut`) ; bilan `#bilan-import` ;
bouton principal « Importer » (rien de prêt), « Importer 1 texte », « Importer N textes », et pendant l'envoi
« Import en cours… (i sur N) » ; bouton secondaire « Annuler » avant, « Fermer » après un import.

États affichés (`Statut`) : prêt → neutre « Prêt » ; écarté par l'aperçu → attention, libellé = le problème ; ajouté →
bon « Ajouté : N passage(s) » ; refusé → critique « Refusé : <raison> » (raison : `champs.titre`, sinon
`champs.texte`, sinon le message) ; non envoyé → neutre « Non envoyé ».

- [ ] **Step 1: écrire les tests qui échouent** (dans `Assistant.spec.js`)

Ajouts aux tests existants :
- `liste vide : invite…` : `expect(bouton('Importer des fichiers').attributes('disabled')).toBeUndefined();`
- `dit que l’assistant n’est pas activé quand la liste répond 404…` :
  `expect(bouton('Importer des fichiers').attributes('disabled')).toBeDefined();`

Aides de test :

```js
const texteDe = (nom, contenu) => new File([contenu], nom);
const etats = () => ecran.findAll('#liste-import li').map((li) => [li.find('.nom-fichier').text(), li.find('.titre-fichier').text(), li.find('.etat-fichier').text()]);
async function choisirFichiers(fichiers) {
    const champ = ecran.find('#fichiers-textes');
    Object.defineProperty(champ.element, 'files', { value: fichiers, configurable: true });
    await champ.trigger('change');
    await vi.waitFor(() => expect(ecran.findAll('#liste-import li')).toHaveLength(fichiers.length)); // FileReader est asynchrone
}
```

Nouveaux tests :

```js
it('importe des fichiers : aperçu, envoi un par un jusqu’à 300 s chacun, bilan, puis la liste est relue', async () => {
    const enAttente = [];
    await ouvrir(ADMIN, { 'POST /rag/textes': ({ corps }) => new Promise((resolve) => enAttente.push(() => resolve({ statut: 201, donnees: resume(20 + enAttente.length, corps.titre, corps.titre === 'Produits' ? 2 : 1) }))) }, '/assistant?onglet=textes');
    await cliquer('Importer des fichiers');
    const fenetre = dialogue('Importer des fichiers');
    expect(fenetre.text()).toContain('Ces textes partent chez Amazon Bedrock pour être analysés.');
    expect(fenetre.find('#fichiers-textes').attributes()).toMatchObject({ accept: '.md,.txt', multiple: '' });
    expect(bouton('Importer').attributes('disabled')).toBeDefined();

    await choisirFichiers([texteDe('01-produits.md', '# Produits\nCrédit.'), texteDe('notes.txt', 'Les agences ouvrent à 8 h.'), texteDe('rapport.pdf', '%PDF')]);
    expect(etats()).toEqual([
        ['01-produits.md', 'Produits', 'Prêt'],
        ['notes.txt', 'notes', 'Prêt'],
        ['rapport.pdf', '—', 'Format non pris en charge : .md ou .txt seulement.']
    ]);
    await cliquer('Importer 2 textes');

    // Un seul envoi à la fois, et la fenêtre ne se ferme pas
    expect(bouton('Import en cours… (1 sur 2)').attributes('disabled')).toBeDefined();
    expect(bouton('Annuler').attributes('disabled')).toBeDefined();
    expect(dialogue('Importer des fichiers').find('.p-dialog-close-button').exists()).toBe(false);
    expect(appelsA('POST /rag/textes')).toHaveLength(1);
    enAttente[0]();
    await flushPromises();
    expect(bouton('Import en cours… (2 sur 2)')).toBeDefined();
    enAttente[1]();
    await flushPromises();

    expect(appelsA('POST /rag/textes').map((a) => [a.corps, a.delai])).toEqual([
        [{ titre: 'Produits', texte: 'Crédit.' }, 300_000],
        [{ titre: 'notes', texte: 'Les agences ouvrent à 8 h.' }, 300_000]
    ]);
    expect(etats().map(([, , etat]) => etat)).toEqual(['Ajouté : 2 passage(s)', 'Ajouté : 1 passage(s)', 'Format non pris en charge : .md ou .txt seulement.']);
    expect(ecran.find('#bilan-import').text()).toBe('2 texte(s) ajouté(s) sur 2.');
    expect(notifications()).toContain('Import terminé');
    expect(appelsA('GET /rag/textes')).toHaveLength(2);
    expect(bouton('Importer').attributes('disabled')).toBeDefined();

    // Une nouvelle sélection remplace l'aperçu et le bilan
    await choisirFichiers([texteDe('autre.md', '# Autre\nTexte.')]);
    expect(etats()).toEqual([['autre.md', 'Autre', 'Prêt']]);
    expect(ecran.find('#bilan-import').exists()).toBe(false);
    expect(bouton('Importer 1 texte').attributes('disabled')).toBeUndefined();

    // Fermée puis rouverte : sélection vide
    await cliquer('Annuler');
    expect(dialogue('Importer des fichiers')).toBeUndefined();
    await cliquer('Importer des fichiers');
    expect(ecran.findAll('#liste-import li')).toHaveLength(0);
});

it('note un refus du serveur et continue ; une panne arrête l’import, la suite n’est pas envoyée', async () => {
    const reponses = [
        { statut: 400, donnees: { erreur: 'Requête invalide', champs: { titre: 'Un autre texte porte déjà ce titre.' } } },
        { statut: 201, donnees: resume(30, 'B', 1) },
        { statut: 503, donnees: { erreur: PANNE } }
    ];
    await ouvrir(ADMIN, { 'POST /rag/textes': () => reponses.shift() }, '/assistant?onglet=textes');
    await cliquer('Importer des fichiers');
    await choisirFichiers(['A', 'B', 'C', 'D'].map((t) => texteDe(`${t}.md`, `# ${t}\nTexte ${t}.`)));
    await cliquer('Importer 4 textes');

    expect(appelsA('POST /rag/textes')).toHaveLength(3);
    expect(etats().map(([, , etat]) => etat)).toEqual(['Refusé : Un autre texte porte déjà ce titre.', 'Ajouté : 1 passage(s)', `Refusé : ${PANNE}`, 'Non envoyé']);
    expect(dialogue('Importer des fichiers').find('.p-message').text()).toContain(`L’import s’est arrêté : ${PANNE}`);
    expect(ecran.find('#bilan-import').text()).toBe('1 texte(s) ajouté(s) sur 4.');
    expect(bouton('Fermer').attributes('disabled')).toBeUndefined();
});

it('signale avant l’envoi un titre déjà pris par la liste et un fichier qui n’est pas en UTF-8, sans rien envoyer', async () => {
    await ouvrir(ADMIN, {}, '/assistant?onglet=textes');
    await cliquer('Importer des fichiers');
    await choisirFichiers([texteDe('p.md', '# procédure PRÊT \nAutre version.'), texteDe('ancien.txt', new Uint8Array([0x44, 0xe9, 0x6a, 0xe0]))]);
    expect(etats()).toEqual([
        ['p.md', 'procédure PRÊT', 'Un autre texte porte déjà ce titre.'],
        ['ancien.txt', '—', 'Accents illisibles : enregistrez le fichier en UTF-8.']
    ]);
    expect(bouton('Importer').attributes('disabled')).toBeDefined();
    expect(appelsA('POST /rag/textes')).toHaveLength(0);
});
```

(`vi` s'ajoute à l'import de `vitest` du fichier.)

- [ ] **Step 2: les lancer pour les voir échouer**

Run: `npx vitest run src/views/Assistant.spec.js --maxWorkers=2 --minWorkers=1`
Expected: FAIL — pas de bouton « Importer des fichiers » (les 5 tests touchés échouent, les autres passent).

- [ ] **Step 3: écrire `ImportTextes.vue`**

Fenêtre `Dialog` (`w-full max-w-3xl mx-4`, `:closable="!occupe"`, `:close-on-escape="!occupe"`), dans le style de
`FormulaireTexte.vue` et de `DepotDocuments.vue` (reprendre le style scoped `.choix-fichiers` de ce dernier). À chaque
ouverture : sélection, aperçu, bilan et message vidés, champ fichier remis à zéro. Au choix des fichiers :
`lireFichiers(fichiers, titresExistants)`, puis l'aperçu remplace le précédent. L'import parcourt les fichiers prêts dans
l'ordre, attend chaque `enregistrerTexte` ; une `ErreurApi` de statut 400 ou 409 marque ce fichier refusé et passe au
suivant ; tout autre statut marque ce fichier refusé avec le message, les suivants « Non envoyé », et met
« L’import s’est arrêté : <message> » dans un `Message` d'erreur en haut ; une autre erreur est relancée. À la fin :
bilan « N texte(s) ajouté(s) sur T. » (`nombre`), puis `importe({ ajoutes, total })`.

- [ ] **Step 4: brancher le bouton dans `TextesAssistant.vue`**

Bouton « Importer des fichiers » (`pi pi-upload`, `severity="secondary"`, `outlined`), à gauche de « Ajouter un texte »,
désactivé dans les mêmes cas. Sur `importe` : toast `success` si au moins un texte est ajouté, sinon `warn`, résumé
« Import terminé », détail « N texte(s) ajouté(s) sur T. », puis `charger()`. `titresExistants` : les titres de la liste.

- [ ] **Step 5: relancer**

Run: `npx vitest run src/views/Assistant.spec.js src/service/importTextes.spec.js --maxWorkers=2 --minWorkers=1`
Expected: PASS, tous les tests des deux fichiers.

- [ ] **Step 6: pas de commit.**

---

### Task 3: guide et vérification complète

**Files:**
- Modify: `GUIDE_FRONTEND.md` (dossier du serveur), partie 18 : « Textes de départ » (paragraphe « Enregistrement… ») et
  liste de contrôle du premier essai (étape 2).
- Outil hors dépôt : `scratchpad/captures/import-textes.mjs` (playwright-core déjà installé dans `scratchpad/captures`).

- [ ] **Step 1: guide** — « Enregistrement » : les dix fichiers d'un coup par « Importer des fichiers » (aperçu, titre
  par la ligne « # … », refus avant l'envoi, envoi un par un, bilan, titre déjà pris jamais remplacé, arrêt sur panne),
  « Ajouter un texte » restant possible pour un texte collé.

- [ ] **Step 2: vérifications du site**

Run (dans `frontend-bancaire`) : `npx vitest run --maxWorkers=2 --minWorkers=1`, puis
`npx eslint src/service/importTextes.js src/service/importTextes.spec.js src/components/assistant/ImportTextes.vue src/components/assistant/TextesAssistant.vue src/views/Assistant.spec.js`
et `npx prettier --check` sur les mêmes fichiers.
Expected: toute la suite passe ; ESLint et Prettier sans remarque ; aucune marque VS Code sur ces fichiers.

- [ ] **Step 3: parcours dans Edge** sur une base jetable (cluster du scratchpad, restauré depuis
  `base-mockaroo-essai.dump`), serveur avec `app.rag.provider=essai`, site par Vite. En administrateur d'essai :
  ouvrir Assistant › Textes de l'assistant, « Importer des fichiers », choisir les dix fichiers de
  `src/main/resources/textes-assistant/`, un PDF et un fichier en Windows-1252.
  Expected: aperçu 10 « Prêt » et 2 écartés ; « Importer 10 textes » ; bilan « 10 texte(s) ajouté(s) sur 10. » ; la
  liste montre les dix titres ; réimporter un fichier donne « Un autre texte porte déjà ce titre. » dans l'aperçu ;
  captures grand écran et téléphone regardées (aucun débordement, aucun texte coupé).
