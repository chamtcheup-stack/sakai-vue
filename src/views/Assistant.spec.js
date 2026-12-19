import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { nombre } from '@/service/format';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Toast from 'primevue/toast';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import Assistant from './Assistant.vue';

const SECRETARIAT = profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'CONSULTER_DOCUMENTS', 'VERIFIER_DOCUMENTS', 'INTERROGER_ASSISTANT']);
const FINANCES = profil('ROLE_FINANCES', ['CONSULTER_CLIENTS', 'FAIRE_OPERATIONS', 'INTERROGER_ASSISTANT']);
const ADMIN = profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'CONSULTER_DOCUMENTS', 'GERER_ASSISTANT', 'INTERROGER_ASSISTANT']);

const REPONSE = {
    reponse: 'Le client fournit sa carte d’identité.\nPuis ses trois derniers bulletins de salaire <b>récents</b>.',
    sources: [
        { titre: 'Procédure prêt', numero: 2, score: 0.913, extrait: 'Pièces à fournir : carte d’identité, trois bulletins.' },
        { titre: 'Conditions des prêts scolaires', numero: 1, score: 0.874, extrait: 'Le prêt scolaire est ouvert aux parents.' }
    ]
};
const PANNE = "L'assistant ne peut pas joindre Amazon Bedrock : trop de demandes en même temps, réessayez dans un instant.";
const INACTIF = 'L’assistant n’est pas activé sur le serveur. Prévenez l’administrateur.';
const resume = (idTexte, titre, nombrePassages, dateMiseAJour = '2026-12-09T10:00:00') => ({ idTexte, titre, dateMiseAJour, nombrePassages });

// Les messages (toasts) et les fenêtres s'affichent hors du composant, dans le corps du document
const ecran = new DOMWrapper(document.body);
let page;
let router;
let appels;
let textes;

async function ouvrir(leProfil, reponses = {}, adresse = '/assistant') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: leProfil },
        'GET /rag/textes': () => ({ donnees: textes }),
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/assistant', name: 'assistant', component: Assistant }] });
    await router.push(adresse);
    page = mount({ render: () => [h(Toast), h(Assistant)] }, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const dialogue = (titre) => ecran.findAll('.p-dialog').find((d) => d.find('.p-dialog-title').text() === titre);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const onglets = () => ecran.findAll('[role="tab"]').map((o) => o.text());
const zoneReponse = () => ecran.find('#reponse-assistant');
const sources = () => ecran.findAll('#reponse-assistant li');
const lignes = () =>
    ecran.findAll('table tbody tr').map((tr) =>
        tr
            .findAll('td')
            .map((td) => td.text())
            .slice(0, 3)
    );
const notifications = () => ecran.find('.p-toast').text();

// Import de fichiers (2026-12-19) : un fichier par texte, lu par FileReader, qui est asynchrone
const texteDe = (nom, contenu) => new File([contenu], nom);
const etats = () => ecran.findAll('#liste-import li').map((li) => [li.find('.nom-fichier').text(), li.find('.titre-fichier').text(), li.find('.etat-fichier').text()]);
async function choisirFichiers(fichiers) {
    const champ = ecran.find('#fichiers-textes');
    Object.defineProperty(champ.element, 'files', { value: fichiers, configurable: true });
    await champ.trigger('change');
    await vi.waitFor(() => expect(ecran.findAll('#liste-import li')).toHaveLength(fichiers.length));
}

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function poser(question) {
    await ecran.find('#question').setValue(question);
    await cliquer('Poser la question');
}

async function ongletTextes() {
    await ecran
        .findAll('[role="tab"]')
        .find((o) => o.text() === 'Textes de l’assistant')
        .trigger('click');
    await flushPromises();
}

describe('assistant', () => {
    beforeEach(() => {
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
        textes = [resume(5, 'Conditions des prêts scolaires', 3), resume(3, 'Procédure prêt', 7, '2026-12-10T08:30:00')];
    });

    afterEach(() => {
        page?.unmount();
        page = null;
        deconnecter();
        document.body.innerHTML = '';
    });

    describe('question', () => {
        it('s’ouvre au Secrétariat sans l’onglet des textes, même demandé dans l’adresse', async () => {
            await ouvrir(SECRETARIAT, {}, '/assistant?onglet=textes');
            expect(onglets()).toEqual(['Poser une question']);
            expect(ecran.find('#question').exists()).toBe(true);
            expect(ecran.text()).toContain('Votre question part chez Amazon Bedrock : n’y mettez aucune donnée personnelle d’un client.');
            expect(appelsA('GET /rag/textes')).toHaveLength(0);
        });

        it('arrête une question vide sous le champ, sans rien envoyer', async () => {
            await ouvrir(SECRETARIAT);
            await poser('   ');
            expect(ecran.find('#question-erreur').text()).toBe('La question est obligatoire.');
            expect(appelsA('POST /rag/question')).toHaveLength(0);
            // Corriger la question efface l'erreur
            await ecran.find('#question').setValue('Bonjour ?');
            expect(ecran.find('#question-erreur').exists()).toBe(false);
        });

        it('compte les caractères de la question, 1 000 au plus', async () => {
            await ouvrir(SECRETARIAT);
            expect(ecran.find('#question').attributes('maxlength')).toBe('1000');
            await ecran.find('#question').setValue('Quelles pièces ?');
            expect(ecran.find('#question-compteur').text()).toBe(`${nombre(16)} / ${nombre(1000)}`);
        });

        it('attend la réponse jusqu’à 150 s, puis l’affiche en texte simple avec ses sources', async () => {
            let repondre;
            await ouvrir(SECRETARIAT, { 'POST /rag/question': () => new Promise((resolve) => (repondre = () => resolve({ donnees: REPONSE }))) });
            await poser('  Quelles pièces pour un prêt scolaire ?  ');

            expect(bouton('L’assistant rédige sa réponse…').attributes('disabled')).toBeDefined();
            expect(appelsA('POST /rag/question').map((a) => [a.corps, a.delai])).toEqual([[{ question: 'Quelles pièces pour un prêt scolaire ?' }, 150_000]]);
            repondre();
            await flushPromises();

            expect(zoneReponse().attributes('aria-live')).toBe('polite');
            // Le texte du modèle n'est jamais lu comme du HTML ; ses retours à la ligne sont gardés
            expect(zoneReponse().find('.texte-reponse').element.textContent).toBe(REPONSE.reponse);
            expect(zoneReponse().find('.texte-reponse').classes()).toContain('whitespace-pre-line');
            expect(zoneReponse().find('b').exists()).toBe(false);
            // Les sources, dans l'ordre reçu, sans leur score
            expect(sources().map((s) => s.find('.source-titre').text())).toEqual(['Procédure prêt, passage 2', 'Conditions des prêts scolaires, passage 1']);
            expect(zoneReponse().text()).not.toMatch(/0[,.]9|91|87/);
            // La question reste dans le champ
            expect(ecran.find('#question').element.value).toBe('  Quelles pièces pour un prêt scolaire ?  ');
            expect(bouton('Poser la question').attributes('disabled')).toBeUndefined();
        });

        it('déplie l’extrait d’une source à la demande', async () => {
            await ouvrir(SECRETARIAT, { 'POST /rag/question': { donnees: REPONSE } });
            await poser('Quelles pièces ?');
            const [premiere, seconde] = sources();
            expect(premiere.find('blockquote').isVisible()).toBe(false);
            expect(premiere.find('button').text()).toBe('Voir le passage');
            expect(premiere.find('button').attributes('aria-expanded')).toBe('false');

            await premiere.find('button').trigger('click');
            expect(premiere.find('blockquote').isVisible()).toBe(true);
            expect(premiere.find('blockquote').text()).toBe('Pièces à fournir : carte d’identité, trois bulletins.');
            expect(premiere.find('button').text()).toBe('Masquer le passage');
            expect(premiere.find('button').attributes('aria-expanded')).toBe('true');
            expect(seconde.find('blockquote').isVisible()).toBe(false);

            await premiere.find('button').trigger('click');
            expect(premiere.find('blockquote').isVisible()).toBe(false);
        });

        it('sans aucun texte, affiche la réponse du serveur sans rubrique Sources', async () => {
            const AUCUN = "L'assistant ne connaît encore aucun texte de l'entreprise : l'administrateur doit en ajouter.";
            await ouvrir(SECRETARIAT, { 'POST /rag/question': { donnees: { reponse: AUCUN, sources: [] } } });
            await poser('Quelles pièces ?');
            expect(zoneReponse().text()).toContain(AUCUN);
            expect(zoneReponse().text()).not.toContain('Sources');
        });

        it('montre sous le champ un refus du serveur sur la question', async () => {
            await ouvrir(SECRETARIAT, { 'POST /rag/question': { statut: 400, donnees: { erreur: 'Requête invalide', champs: { question: 'La question fait 1 000 caractères au plus.' } } } });
            await poser('Bonjour ?');
            expect(ecran.find('#question-erreur').text()).toBe('La question fait 1 000 caractères au plus.');
            expect(zoneReponse().find('.p-message').exists()).toBe(false);
        });

        it('montre une panne au-dessus de la réponse, et retire la réponse précédente', async () => {
            let panne = false;
            await ouvrir(SECRETARIAT, { 'POST /rag/question': () => (panne ? { statut: 503, donnees: { erreur: PANNE } } : { donnees: REPONSE }) });
            await poser('Quelles pièces ?');
            expect(zoneReponse().find('.texte-reponse').exists()).toBe(true);

            panne = true;
            await poser('Et pour un prêt immobilier ?');
            // En tête de la zone de réponse (dans les tests, la transition du message est un élément à part entière)
            expect(zoneReponse().element.firstElementChild.textContent).toContain(PANNE);
            expect(zoneReponse().find('.p-message').text()).toContain(PANNE);
            expect(zoneReponse().find('.texte-reponse').exists()).toBe(false);
            expect(sources()).toHaveLength(0);
        });

        it('dit que l’assistant n’est pas activé quand le serveur ne connaît pas la question', async () => {
            await ouvrir(SECRETARIAT);
            await poser('Bonjour ?');
            expect(zoneReponse().find('.p-message').text()).toContain(INACTIF);
        });
    });

    describe('textes de l’assistant', () => {
        it('s’ouvrent à l’administrateur dans un second onglet, gardé dans l’adresse', async () => {
            await ouvrir(ADMIN);
            expect(onglets()).toEqual(['Poser une question', 'Textes de l’assistant']);
            expect(appelsA('GET /rag/textes')).toHaveLength(0);

            await ongletTextes();
            expect(router.currentRoute.value.query.onglet).toBe('textes');
            expect(appelsA('GET /rag/textes')).toHaveLength(1);
            expect(lignes()).toEqual([
                ['Conditions des prêts scolaires', '09/12/2026', '3'],
                ['Procédure prêt', '10/12/2026', '7']
            ]);
        });

        it('liste vide : invite à ajouter les procédures et les conditions', async () => {
            textes = [];
            await ouvrir(ADMIN, {}, '/assistant?onglet=textes');
            expect(ecran.text()).toContain('Aucun texte pour l’instant. Ajoutez les procédures et les conditions que l’assistant doit connaître.');
            expect(bouton('Ajouter un texte').attributes('disabled')).toBeUndefined();
            expect(bouton('Importer des fichiers').attributes('disabled')).toBeUndefined();
        });

        it('dit que l’assistant n’est pas activé quand la liste répond 404, et n’offre pas d’ajout', async () => {
            await ouvrir(ADMIN, { 'GET /rag/textes': { statut: 404 } }, '/assistant?onglet=textes');
            expect(ecran.text()).toContain(INACTIF);
            expect(bouton('Ajouter un texte').attributes('disabled')).toBeDefined();
            expect(bouton('Importer des fichiers').attributes('disabled')).toBeDefined();
        });

        it('ajoute un texte : contrôle sur place, analyse jusqu’à 300 s, puis la liste est relue', async () => {
            let finir;
            await ouvrir(
                ADMIN,
                {
                    'POST /rag/textes': () =>
                        new Promise(
                            (resolve) =>
                                (finir = () => {
                                    textes = [...textes, resume(9, 'Horaires des agences', 1, '2026-12-17T09:00:00')];
                                    resolve({ statut: 201, donnees: resume(9, 'Horaires des agences', 1, '2026-12-17T09:00:00') });
                                })
                        )
                },
                '/assistant?onglet=textes'
            );
            await cliquer('Ajouter un texte');
            const fenetre = dialogue('Ajouter un texte');
            expect(fenetre.text()).toContain('Ce texte part chez Amazon Bedrock pour être analysé.');
            expect(fenetre.find('#titre-texte').attributes('maxlength')).toBe('255');

            await cliquer('Ajouter le texte');
            expect(fenetre.find('#titre-texte-erreur').text()).toBe('Le titre est obligatoire.');
            expect(fenetre.find('#contenu-texte-erreur').text()).toBe('Le texte est obligatoire.');
            expect(appelsA('POST /rag/textes')).toHaveLength(0);

            await fenetre.find('#titre-texte').setValue('  Horaires des agences  ');
            await fenetre.find('#contenu-texte').setValue('Les agences ouvrent de 8 h à 15 h 30.\n');
            expect(fenetre.find('#contenu-texte-compteur').text()).toBe(`${nombre(38)} / ${nombre(100_000)} caractères`);
            await cliquer('Ajouter le texte');

            // Pendant l'analyse, la fenêtre ne se ferme pas
            expect(bouton('Analyse du texte…').attributes('disabled')).toBeDefined();
            expect(dialogue('Ajouter un texte').find('.p-dialog-close-button').exists()).toBe(false);
            expect(appelsA('POST /rag/textes').map((a) => [a.corps, a.delai])).toEqual([[{ titre: 'Horaires des agences', texte: 'Les agences ouvrent de 8 h à 15 h 30.' }, 300_000]]);

            finir();
            await flushPromises();
            expect(dialogue('Ajouter un texte')).toBeUndefined();
            expect(notifications()).toContain('Texte ajouté');
            expect(notifications()).toContain('Horaires des agences');
            expect(appelsA('GET /rag/textes')).toHaveLength(2);
            expect(lignes().map(([titre]) => titre)).toContain('Horaires des agences');
        });

        it('signale un texte trop long au lieu de le couper', async () => {
            await ouvrir(ADMIN, {}, '/assistant?onglet=textes');
            await cliquer('Ajouter un texte');
            const fenetre = dialogue('Ajouter un texte');
            expect(fenetre.find('#contenu-texte').attributes('maxlength')).toBeUndefined();
            await fenetre.find('#titre-texte').setValue('Long');
            await fenetre.find('#contenu-texte').setValue('x'.repeat(100_001));
            expect(fenetre.find('#contenu-texte-compteur').classes()).toContain('champ-erreur');
            await cliquer('Ajouter le texte');
            expect(fenetre.find('#contenu-texte-erreur').text()).toBe('Le texte fait 100 000 caractères au plus.');
            expect(appelsA('POST /rag/textes')).toHaveLength(0);
        });

        it('montre un titre en double sous son champ, et une panne en haut de la fenêtre', async () => {
            let reponse = { statut: 400, donnees: { erreur: 'Requête invalide', champs: { titre: 'Un autre texte porte déjà ce titre.' } } };
            await ouvrir(ADMIN, { 'POST /rag/textes': () => reponse }, '/assistant?onglet=textes');
            await cliquer('Ajouter un texte');
            const fenetre = dialogue('Ajouter un texte');
            await fenetre.find('#titre-texte').setValue('PROCÉDURE PRÊT');
            await fenetre.find('#contenu-texte').setValue('Autre version.');
            await cliquer('Ajouter le texte');
            expect(fenetre.find('#titre-texte-erreur').text()).toBe('Un autre texte porte déjà ce titre.');
            expect(fenetre.find('.p-message').exists()).toBe(false);

            reponse = { statut: 503, donnees: { erreur: PANNE } };
            await fenetre.find('#titre-texte').setValue('Procédure prêt, version 2');
            await cliquer('Ajouter le texte');
            expect(fenetre.find('.p-message').text()).toContain(PANNE);
            expect(dialogue('Ajouter un texte')).toBeDefined();
            expect(appelsA('GET /rag/textes')).toHaveLength(1);
        });

        it('importe des fichiers : aperçu, envoi un par un jusqu’à 300 s chacun, bilan, puis la liste est relue', async () => {
            const enAttente = [];
            await ouvrir(
                ADMIN,
                {
                    'POST /rag/textes': ({ corps }) => new Promise((resolve) => enAttente.push(() => resolve({ statut: 201, donnees: resume(20 + enAttente.length, corps.titre, corps.titre === 'Produits' ? 2 : 1) })))
                },
                '/assistant?onglet=textes'
            );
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
            // Au-dessus de la liste : visible sans faire défiler la fenêtre, même avec beaucoup de fichiers
            expect(ecran.find('#bilan-import').element.compareDocumentPosition(ecran.find('#liste-import').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

        it('modifie un texte : son contenu est relu, puis remplacé', async () => {
            await ouvrir(
                ADMIN,
                {
                    'GET /rag/textes/3': { donnees: { ...resume(3, 'Procédure prêt', 7), texte: 'Ancienne procédure.' } },
                    'PUT /rag/textes/3': { donnees: resume(3, 'Procédure prêt', 2, '2026-12-17T11:00:00') }
                },
                '/assistant?onglet=textes'
            );
            await cliquer('Modifier Procédure prêt');
            const fenetre = dialogue('Modifier le texte');
            expect(fenetre.find('#titre-texte').element.value).toBe('Procédure prêt');
            expect(fenetre.find('#contenu-texte').element.value).toBe('Ancienne procédure.');

            await fenetre.find('#contenu-texte').setValue('Nouvelle procédure.');
            await cliquer('Enregistrer');
            expect(appelsA('PUT /rag/textes/3').map((a) => [a.corps, a.delai])).toEqual([[{ titre: 'Procédure prêt', texte: 'Nouvelle procédure.' }, 300_000]]);
            expect(dialogue('Modifier le texte')).toBeUndefined();
            expect(notifications()).toContain('Texte modifié');
            expect(appelsA('GET /rag/textes')).toHaveLength(2);
        });

        it('un texte disparu entre-temps : le dit, sans rien proposer d’enregistrer', async () => {
            await ouvrir(ADMIN, { 'GET /rag/textes/3': { statut: 404, donnees: { erreur: 'Texte introuvable' } } }, '/assistant?onglet=textes');
            await cliquer('Modifier Procédure prêt');
            const fenetre = dialogue('Modifier le texte');
            expect(fenetre.find('.p-message').text()).toContain('Texte introuvable');
            expect(fenetre.find('#titre-texte').exists()).toBe(false);
            expect(bouton('Enregistrer').attributes('disabled')).toBeDefined();
        });

        it('supprime un texte après confirmation seulement', async () => {
            await ouvrir(
                ADMIN,
                {
                    'DELETE /rag/textes/3': () => {
                        textes = textes.filter((t) => t.idTexte !== 3);
                        return { statut: 204 };
                    }
                },
                '/assistant?onglet=textes'
            );
            await cliquer('Supprimer Procédure prêt');
            expect(dialogue('Supprimer le texte').text()).toContain('Supprimer « Procédure prêt » ? L’assistant ne s’en servira plus.');
            await cliquer('Annuler');
            expect(dialogue('Supprimer le texte')).toBeUndefined();
            expect(appelsA('DELETE /rag/textes/3')).toHaveLength(0);

            await cliquer('Supprimer Procédure prêt');
            await cliquer('Confirmer la suppression');
            expect(appelsA('DELETE /rag/textes/3')).toHaveLength(1);
            expect(dialogue('Supprimer le texte')).toBeUndefined();
            expect(notifications()).toContain('Texte supprimé');
            expect(lignes()).toEqual([['Conditions des prêts scolaires', '09/12/2026', '3']]);
        });

        it('un refus de suppression reste dans la fenêtre', async () => {
            await ouvrir(ADMIN, { 'DELETE /rag/textes/3': { statut: 503, donnees: { erreur: 'Base indisponible' } } }, '/assistant?onglet=textes');
            await cliquer('Supprimer Procédure prêt');
            await cliquer('Confirmer la suppression');
            expect(dialogue('Supprimer le texte').find('.p-message').text()).toContain('Base indisponible');
        });
    });

    describe('ouvert à tout le personnel, avec les questions restées sans réponse (2026-12-18)', () => {
        it('les Finances posent leurs questions, sans l’onglet des textes', async () => {
            await ouvrir(FINANCES, { 'POST /rag/question': { donnees: REPONSE } });
            expect(onglets()).toEqual(['Poser une question']);
            await poser('Comment annuler une opération ?');
            expect(appelsA('POST /rag/question')).toHaveLength(1);
            expect(appelsA('GET /rag/questions-sans-reponse')).toHaveLength(0);
        });

        it('l’administrateur lit les questions restées sans réponse et en retire une', async () => {
            let questions = [
                { idQuestion: 4, question: 'Quelle est la pénalité de retard ?', dateQuestion: '2026-12-18T09:30:00', role: 'ROLE_FINANCES' },
                { idQuestion: 3, question: 'Quels sont les horaires des agences ?', dateQuestion: '2026-12-17T16:05:00', role: null }
            ];
            await ouvrir(ADMIN, {
                'GET /rag/questions-sans-reponse': () => ({ donnees: questions }),
                'DELETE /rag/questions-sans-reponse/4': () => {
                    questions = questions.filter((q) => q.idQuestion !== 4);
                    return { statut: 204 };
                }
            });
            await ongletTextes();
            const section = () => ecran.find('#questions-sans-reponse').text();
            for (const attendu of ['Questions restées sans réponse', 'Quelle est la pénalité de retard ?', 'Finances et comptabilité', '18/12/2026', 'Quels sont les horaires des agences ?']) {
                expect(section()).toContain(attendu);
            }
            await cliquer('Retirer la question n° 4');
            expect(appelsA('DELETE /rag/questions-sans-reponse/4')).toHaveLength(1);
            expect(section()).not.toContain('Quelle est la pénalité de retard ?');
            expect(section()).toContain('Quels sont les horaires des agences ?');
        });

        it('aucune question en attente : le dit', async () => {
            await ouvrir(ADMIN, { 'GET /rag/questions-sans-reponse': { donnees: [] } });
            await ongletTextes();
            expect(ecran.find('#questions-sans-reponse').text()).toContain('Aucune question restée sans réponse.');
        });
    });
});
