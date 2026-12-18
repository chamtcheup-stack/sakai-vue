import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Documents from './Documents.vue';

const SECRETARIAT = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DOCUMENTS', 'VERIFIER_DOCUMENTS', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE', 'CONSULTER_ALERTES', 'TRAITER_ALERTES', 'DETECTER_ANOMALIES'];
const ENGAGEMENTS = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_DOCUMENTS'];
const ADMIN = ['CONSULTER_MIGRATION', 'CONSULTER_CLIENTS', 'CONSULTER_PRETS', 'CONSULTER_DOCUMENTS', 'DETECTER_ANOMALIES'];

const document_ = (idDocument, statutVerification, scoreConfiance, autres = {}) => ({
    idDocument,
    idClient: 5,
    nomClient: 'Mballa Jeanne',
    idPret: null,
    typeDocument: 'Carte nationale d’identité',
    nomFichier: `piece-${idDocument}.png`,
    dateUpload: '2026-12-04',
    statutVerification,
    scoreConfiance,
    champsConnus: {},
    champsInconnus: {},
    dateVerification: null,
    idUtilisateurVerificateur: null,
    motifRejet: null,
    texte: null,
    ...autres
});
// Comme le serveur : le plus récent d'abord
const LISTE = [
    document_(42, 'EN_ATTENTE', 93),
    document_(41, 'EN_ATTENTE', 46, { idClient: 6, nomClient: 'Kamga Paul', typeDocument: 'Bulletin de salaire', nomFichier: 'bulletin.pdf', dateUpload: '2026-12-03' }),
    document_(40, 'INCOMPLET', 88),
    document_(39, 'ECHEC_LECTURE', 0),
    document_(38, 'VALIDE', 97, { dateVerification: '2026-12-04T09:30:00', idUtilisateurVerificateur: 3 }),
    document_(37, 'REJETE', 52, { dateVerification: '2026-12-04T09:40:00', idUtilisateurVerificateur: 3, motifRejet: 'Pièce expirée' }),
    document_(36, 'EN_ATTENTE', null)
];
const JEANNE = { idClient: 5, nom: 'Mballa', prenom: 'Jeanne', nomComplet: 'Mballa Jeanne', dateNaissanceCreation: '1990-03-12' };

const ecran = new DOMWrapper(document.body);
let page;
let appels;

async function ouvrir(droits, reponses = {}, adresse = '/documents') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_SECRETARIAT', droits, 3) },
        'GET /documents': { donnees: LISTE },
        'GET /clients/5': { donnees: JEANNE },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/documents', name: 'documents', component: Documents },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/prets', name: 'prets', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Documents, { global: { plugins: [PrimeVue, ToastService, router], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const lignes = () => page.findAll('#liste-documents table tbody tr');
const numerosAffiches = () => lignes().map((l) => l.find('td').text());
const ligne = (numero) => lignes().find((l) => l.find('td').text() === String(numero));
const tuile = (libelle) =>
    page
        .findAll('.tuile')
        .find((t) => t.find('.tuile-libelle').text() === libelle)
        ?.find('.tuile-valeur')
        .text();

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function choisirDate(id, valeur) {
    page.findAllComponents({ name: 'DatePicker' })
        .find((c) => c.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function choisirStatut(valeur) {
    page.findAllComponents({ name: 'Select' })
        .find((s) => s.props('labelId') === 'statut-documents')
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function seulementPeuFiables(valeur) {
    page.findAllComponents({ name: 'Checkbox' })
        .find((c) => c.props('inputId') === 'peu-fiables')
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('page Documents : la liste', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('montre les documents à vérifier, le plus ancien d’abord, et les chiffres par statut', async () => {
        await ouvrir(SECRETARIAT);
        expect(appelsA('GET /documents')).toHaveLength(1);
        expect(appelsA('GET /documents')[0].params?.idClient).toBeUndefined();
        expect(numerosAffiches()).toEqual(['36', '39', '40', '41', '42']);
        expect([tuile('En attente'), tuile('Incomplets'), tuile('Illisibles'), tuile('Peu fiables à vérifier'), tuile('Validés'), tuile('Rejetés')]).toEqual(['3', '1', '1', '1', '1', '1']);
        expect(ligne(41).text()).toContain('Kamga Paul');
        expect(ligne(41).text()).toContain('Bulletin de salaire');
        expect(ligne(41).text()).toContain('bulletin.pdf');
        expect(ligne(41).text()).toContain('03/12/2026');
        expect(ligne(39).text()).toContain('Illisible');
        expect(ligne(42).find('a').attributes('href')).toBe('/documents?document=42');
    });

    it('marque peu fiable un document lu sous 60, et filtre sur les peu fiables', async () => {
        await ouvrir(SECRETARIAT);
        expect(ligne(41).text()).toContain('46');
        expect(ligne(41).text()).toContain('Peu fiable');
        expect(ligne(42).text()).not.toContain('Peu fiable');
        expect(ligne(39).text()).not.toContain('Peu fiable');
        expect(ligne(36).text()).toContain('non mesurée');

        await seulementPeuFiables(true);
        expect(numerosAffiches()).toEqual(['41']);
        await choisirStatut('TOUS');
        expect(numerosAffiches()).toEqual(['41', '37']);
    });

    it('marque « Expirée » une pièce dont la date d’expiration est passée', async () => {
        await ouvrir(SECRETARIAT, { 'GET /documents': { donnees: [document_(50, 'EN_ATTENTE', 90, { dateExpiration: '2020-12-31' }), document_(51, 'EN_ATTENTE', 90, { dateExpiration: '2099-01-01' })] } });
        expect(ligne(50).text()).toContain('Expirée');
        expect(ligne(51).text()).not.toContain('Expirée');
    });

    it('filtre par statut dans le navigateur', async () => {
        await ouvrir(SECRETARIAT);
        await choisirStatut('TOUS');
        expect(numerosAffiches()).toEqual(['42', '41', '40', '39', '38', '37', '36']);
        await choisirStatut('REJETE');
        expect(numerosAffiches()).toEqual(['37']);
        expect(appelsA('GET /documents')).toHaveLength(1);
    });

    it('filtre par client depuis l’adresse', async () => {
        await ouvrir(SECRETARIAT, {}, '/documents?client=5');
        expect(appelsA('GET /documents')[0].params).toEqual({ idClient: 5 });
        expect(page.text()).toContain('Client : Mballa Jeanne');
        expect(bouton('Tous les clients').exists()).toBe(true);
    });

    it('Secrétariat : déposer, essayer une lecture et signaler', async () => {
        await ouvrir(SECRETARIAT);
        expect(bouton('Déposer des documents')).toBeDefined();
        expect(bouton('Essayer une lecture')).toBeDefined();
        expect(page.text()).toContain('Documents peu fiables');
        expect(page.text()).toContain('Le serveur regarde tous les documents, décidés compris. Les alertes créées se lisent dans la Supervision.');
    });

    it('Engagements : lecture seule, sans signalement', async () => {
        await ouvrir(ENGAGEMENTS);
        expect(numerosAffiches()).toEqual(['36', '39', '40', '41', '42']);
        expect(bouton('Déposer des documents')).toBeUndefined();
        expect(bouton('Essayer une lecture')).toBeUndefined();
        expect(page.text()).not.toContain('Documents peu fiables');
    });

    it('administrateur : lecture et signalement', async () => {
        await ouvrir(ADMIN);
        expect(bouton('Déposer des documents')).toBeUndefined();
        expect(bouton('Essayer une lecture')).toBeUndefined();
        expect(page.text()).toContain('Documents peu fiables');
    });

    it('la liste se relit toutes les 5 s tant qu’un document est en lecture', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        let tours = 0;
        await ouvrir(SECRETARIAT, { 'GET /documents': () => ({ donnees: tours++ === 0 ? [document_(46, 'EN_LECTURE', null), ...LISTE] : LISTE }) });
        expect(page.text()).toContain('1 document en cours de lecture');
        await vi.advanceTimersByTimeAsync(5000);
        await flushPromises();
        expect(appelsA('GET /documents')).toHaveLength(2);
        expect(page.text()).not.toContain('en cours de lecture');
        await vi.advanceTimersByTimeAsync(15000);
        await flushPromises();
        expect(appelsA('GET /documents')).toHaveLength(2);
        vi.useRealTimers();
    });

    it('une erreur de chargement s’affiche avec Réessayer', async () => {
        let fois = 0;
        await ouvrir(SECRETARIAT, { 'GET /documents': () => (++fois === 1 ? { statut: 503, donnees: { erreur: 'Base indisponible' } } : { donnees: LISTE }) });
        expect(page.text()).toContain('Base indisponible');
        await cliquer('Réessayer');
        expect(appelsA('GET /documents')).toHaveLength(2);
        expect(numerosAffiches()).toEqual(['36', '39', '40', '41', '42']);
    });
});

// ----- La fiche d'un document -----
const COMPLET_42 = document_(42, 'EN_ATTENTE', 93, {
    idPret: 12,
    champsConnus: { typeDocument: 'Carte nationale d’identité', nom: 'MBALLA', prenom: 'Jeanne', date_naissance: '12/03/1990', montant: '150 000 FCFA', date: '12/03/1990' },
    champsInconnus: { numerocni: '112233' },
    texte: 'Type de document : Carte nationale d’identité\nNom : MBALLA\nPrénom : Jeanne'
});
const COMPLET_40 = document_(40, 'INCOMPLET', 88, { champsConnus: { nom: 'Ngo', date_naissance: '12/03/90' }, texte: 'Nom : Ngo' });
const COMPLET_39 = document_(39, 'ECHEC_LECTURE', 0, { texte: null });
const VALIDE_42 = { ...COMPLET_42, statutVerification: 'VALIDE', dateVerification: '2026-12-04T10:15:00', idUtilisateurVerificateur: 3 };
const REJETE_42 = { ...COMPLET_42, statutVerification: 'REJETE', dateVerification: '2026-12-04T10:20:00', idUtilisateurVerificateur: 3, motifRejet: 'Pièce expirée' };
const IMAGE = () => ({ donnees: new Blob(['png'], { type: 'image/png' }) });
const FICHE = {
    'GET /documents/42': { donnees: COMPLET_42 },
    'GET /documents/40': { donnees: COMPLET_40 },
    'GET /documents/39': { donnees: COMPLET_39 },
    'GET /documents/42/fichier': IMAGE,
    'GET /documents/40/fichier': IMAGE,
    'GET /documents/39/fichier': () => ({ donnees: new Blob(['%PDF'], { type: 'application/pdf' }) })
};
const controle = () => page.find('#controle-client');
const ligneControle = (libelle) =>
    controle()
        .findAll('li')
        .find((l) => l.find('.controle-libelle').text() === libelle);

describe('page Documents : la fiche', () => {
    beforeEach(() => {
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
        URL.createObjectURL = vi.fn(() => 'blob:apercu');
        URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('fiche : fichier affiché, confiance, champs reconnus, autres champs et texte lu', async () => {
        await ouvrir(SECRETARIAT, FICHE, '/documents?document=42');
        expect(page.find('#fiche-document').exists()).toBe(true);
        expect(page.find('#liste-documents').isVisible()).toBe(false);
        expect(page.text()).toContain('Document n° 42');
        expect(appelsA('GET /documents/42/fichier')).toHaveLength(1);
        expect(page.find('img[src="blob:apercu"]').exists()).toBe(true);
        expect(page.find('a[download="piece-42.png"]').attributes('href')).toBe('blob:apercu');
        const lus = page.find('#champs-lus');
        expect(lus.text()).toContain('93 / 100');
        expect(lus.text()).toContain('Lecture fiable');
        expect(lus.text()).toContain('Montant');
        expect(lus.text()).toContain('150 000 FCFA');
        expect(lus.text()).toContain('numerocni');
        expect(lus.text()).toContain('112233');
        // Le nom, le prénom et la date de naissance sont déjà dans le contrôle
        expect(lus.text()).not.toContain('Date de naissance');
        expect(lus.find('details').attributes('open')).toBeUndefined();
        expect(lus.find('details summary').text()).toBe('Texte lu');
        expect(lus.find('details pre').text()).toContain('Prénom : Jeanne');

        await cliquer('Retour à la liste');
        expect(page.find('#fiche-document').exists()).toBe(false);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:apercu');
    });

    it('compare le nom, le prénom et la date de naissance à la fiche du client', async () => {
        await ouvrir(SECRETARIAT, FICHE, '/documents?document=42');
        expect(appelsA('GET /clients/5')).toHaveLength(1);
        expect(ligneControle('Nom').text()).toContain('MBALLA');
        expect(ligneControle('Nom').text()).toContain('Mballa');
        expect(['Nom', 'Prénom', 'Date de naissance'].map((l) => ligneControle(l).find('.statut').text())).toEqual(['Concorde', 'Concorde', 'Concorde']);
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(SECRETARIAT, FICHE, '/documents?document=40');
        expect(['Nom', 'Prénom', 'Date de naissance'].map((l) => ligneControle(l).find('.statut').text())).toEqual(['Diffère', 'Non lu', 'À vérifier à l’œil']);
    });

    it('sans CONSULTER_CLIENTS, pas de contrôle, le reste s’affiche', async () => {
        await ouvrir(['CONSULTER_DOCUMENTS'], FICHE, '/documents?document=42');
        expect(appelsA('GET /clients/5')).toHaveLength(0);
        expect(controle().exists()).toBe(false);
        expect(page.find('#champs-lus').text()).toContain('Date de naissance');
        expect(page.text()).toContain('Mballa Jeanne');
    });

    it('un fichier introuvable n’empêche pas la fiche', async () => {
        await ouvrir(SECRETARIAT, { ...FICHE, 'GET /documents/42/fichier': { statut: 404, donnees: new Blob(['{}'], { type: 'application/json' }) } }, '/documents?document=42');
        expect(page.text()).toContain('Le fichier n’a pas pu être lu');
        expect(page.find('img').exists()).toBe(false);
        expect(page.find('#champs-lus').text()).toContain('93 / 100');
        expect(bouton('Valider')).toBeDefined();
    });

    it('un PDF s’affiche dans un cadre ; un illisible se décide aussi', async () => {
        await ouvrir(SECRETARIAT, FICHE, '/documents?document=39');
        expect(page.find('iframe[src="blob:apercu"]').exists()).toBe(true);
        expect(page.find('#champs-lus').text()).toContain('La lecture automatique a échoué');
        expect(page.find('#champs-lus').text()).not.toContain('Peu fiable');
        expect(bouton('Valider')).toBeDefined();
        expect(bouton('Rejeter')).toBeDefined();
    });

    it('incomplet : rappelle qu’un champ demandé n’a pas été trouvé', async () => {
        await ouvrir(SECRETARIAT, FICHE, '/documents?document=40');
        expect(page.find('#champs-lus').text()).toContain('Un champ demandé n’a pas été trouvé sur ce document.');
    });

    it('valide après confirmation', async () => {
        await ouvrir(SECRETARIAT, { ...FICHE, 'POST /documents/42/valider': { donnees: VALIDE_42 } }, '/documents?document=42');
        appels.length = 0;
        await cliquer('Valider');
        expect(ecran.text()).toContain('La décision est définitive');
        expect(appelsA('POST /documents/42/valider')).toHaveLength(0);
        // Une carte d'identité se valide avec sa date d'expiration (2026-12-18)
        await choisirDate('expiration-validation', new Date(2031, 4, 12));
        await cliquer('Confirmer la validation');

        expect(appelsA('POST /documents/42/valider')).toHaveLength(1);
        expect(appelsA('POST /documents/42/valider')[0].corps).toEqual({ dateExpiration: '2031-05-12' });
        expect(page.text()).toContain('Validé le 04/12/2026');
        expect(page.text()).toContain('par le compte n° 3');
        expect(bouton('Valider')).toBeUndefined();
        expect(appelsA('GET /documents')).toHaveLength(1);
    });

    it('pièce d’identité : la date d’expiration est demandée, et un refus du serveur va sous le champ', async () => {
        const refus = 'Cette pièce a expiré le 31/12/2020 : rejetez-la avec le motif « document expiré ».';
        await ouvrir(SECRETARIAT, { ...FICHE, 'POST /documents/42/valider': { statut: 400, donnees: { erreur: 'Données invalides', champs: { dateExpiration: refus } } } }, '/documents?document=42');
        await cliquer('Valider');
        await cliquer('Confirmer la validation');
        expect(appelsA('POST /documents/42/valider')).toHaveLength(0);
        expect(ecran.find('#expiration-validation-erreur').text()).toBe('La date d’expiration d’une pièce d’identité est obligatoire.');

        await choisirDate('expiration-validation', new Date(2020, 11, 31));
        await cliquer('Confirmer la validation');
        expect(appelsA('POST /documents/42/valider')[0].corps).toEqual({ dateExpiration: '2020-12-31' });
        expect(ecran.find('#expiration-validation-erreur').text()).toBe(refus);
    });

    it('la date d’expiration lue préremplit la validation', async () => {
        const lue = { ...COMPLET_42, idDocument: 47, dateExpiration: '2031-05-12', champsConnus: { ...COMPLET_42.champsConnus, date_expiration: '12/05/2031' } };
        await ouvrir(SECRETARIAT, { 'GET /documents/47': { donnees: lue }, 'GET /documents/47/fichier': IMAGE, 'POST /documents/47/valider': { donnees: { ...lue, statutVerification: 'VALIDE' } } }, '/documents?document=47');
        await cliquer('Valider');
        await cliquer('Confirmer la validation');
        expect(appelsA('POST /documents/47/valider')[0].corps).toEqual({ dateExpiration: '2031-05-12' });
        expect(page.text()).toContain('Document validé.');
    });

    it('bulletin : le revenu mensuel lu face à celui de la fiche ; une autre pièce se valide sans date', async () => {
        const bulletin = document_(48, 'EN_ATTENTE', 90, { typeDocument: 'Bulletin de salaire', champsConnus: { nom: 'MBALLA', salaire_net: '245 000 FCFA' } });
        await ouvrir(
            SECRETARIAT,
            {
                'GET /documents/48': { donnees: bulletin },
                'GET /documents/48/fichier': IMAGE,
                'GET /clients/5': { donnees: { ...JEANNE, revenuMensuel: 250000 } },
                'POST /documents/48/valider': { donnees: { ...bulletin, statutVerification: 'VALIDE' } }
            },
            '/documents?document=48'
        );
        const revenu = ligneControle('Revenu mensuel');
        expect(revenu.text()).toContain('245 000 FCFA');
        expect(revenu.text()).toContain('Concorde');
        await cliquer('Valider');
        await cliquer('Confirmer la validation');
        expect(appelsA('POST /documents/48/valider')[0].corps).toEqual({});
    });

    it('fiche : « Expire le … », et « Expirée » une fois la date passée', async () => {
        const expiree = { ...VALIDE_42, idDocument: 49, dateExpiration: '2020-12-31' };
        await ouvrir(SECRETARIAT, { 'GET /documents/49': { donnees: expiree }, 'GET /documents/49/fichier': IMAGE }, '/documents?document=49');
        const texte = page.find('#fiche-document').text();
        expect(texte).toContain('31/12/2020');
        expect(texte).toContain('Expirée');
    });

    it('rejette avec un motif obligatoire', async () => {
        await ouvrir(SECRETARIAT, { ...FICHE, 'POST /documents/42/rejeter': { donnees: REJETE_42 } }, '/documents?document=42');
        await cliquer('Rejeter');
        expect(ecran.find('#motif-rejet').attributes('maxlength')).toBe('255');
        await ecran.find('#formulaire-rejet').trigger('submit');
        await flushPromises();
        expect(ecran.text()).toContain('Indiquez le motif du rejet.');
        expect(appelsA('POST /documents/42/rejeter')).toHaveLength(0);

        await ecran.find('#motif-rejet').setValue('  Pièce expirée ');
        await ecran.find('#formulaire-rejet').trigger('submit');
        await flushPromises();
        expect(appelsA('POST /documents/42/rejeter')[0].corps).toEqual({ motif: 'Pièce expirée' });
        expect(page.text()).toContain('Rejeté le 04/12/2026 10:20, par le compte n° 3 : Pièce expirée');
        expect(bouton('Rejeter')).toBeUndefined();
    });

    it('document décidé ailleurs : le refus s’affiche et la fiche se relit', async () => {
        let lectures = 0;
        await ouvrir(
            SECRETARIAT,
            {
                ...FICHE,
                'GET /documents/42': () => ({ donnees: ++lectures === 1 ? COMPLET_42 : VALIDE_42 }),
                'POST /documents/42/valider': { statut: 400, donnees: { erreur: 'Le document n°42 est déjà VALIDE : la décision ne change plus.' } }
            },
            '/documents?document=42'
        );
        await cliquer('Valider');
        await choisirDate('expiration-validation', new Date(2031, 4, 12));
        await cliquer('Confirmer la validation');

        expect(page.text()).toContain('Le document n°42 est déjà VALIDE : la décision ne change plus.');
        expect(appelsA('GET /documents/42')).toHaveLength(2);
        expect(appelsA('GET /documents')).toHaveLength(2);
        expect(page.text()).toContain('Validé le 04/12/2026');
        expect(bouton('Valider')).toBeUndefined();
    });

    it('en lecture : ni Valider ni Rejeter, « Lecture en cours », puis la fiche se relit', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        let lectures = 0;
        const enLecture = { ...COMPLET_42, statutVerification: 'EN_LECTURE', scoreConfiance: null, champsConnus: {}, champsInconnus: {}, texte: null };
        await ouvrir(SECRETARIAT, { ...FICHE, 'GET /documents/42': () => ({ donnees: lectures++ === 0 ? enLecture : COMPLET_42 }) }, '/documents?document=42');
        expect(page.find('#fiche-document').text()).toContain('Lecture en cours');
        expect(bouton('Valider')).toBeUndefined();
        expect(bouton('Rejeter')).toBeUndefined();
        await vi.advanceTimersByTimeAsync(5000);
        await flushPromises();
        expect(bouton('Valider')).toBeTruthy();
        expect(page.find('#fiche-document').text()).not.toContain('Lecture en cours');
        vi.useRealTimers();
    });

    it('Engagements : ni Valider ni Rejeter', async () => {
        await ouvrir(ENGAGEMENTS, FICHE, '/documents?document=42');
        expect(page.find('#champs-lus').text()).toContain('93 / 100');
        expect(bouton('Valider')).toBeUndefined();
        expect(bouton('Rejeter')).toBeUndefined();
    });

    it('prêt : lien vers /prets?pret=12 avec CONSULTER_PRETS, sinon « prêt n° 12 »', async () => {
        await ouvrir(ADMIN, FICHE, '/documents?document=42');
        expect(page.find('a[href="/prets?pret=12"]').exists()).toBe(true);
        expect(page.find('a[href="/clients?client=5"]').text()).toBe('Mballa Jeanne');
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(SECRETARIAT, FICHE, '/documents?document=42');
        expect(page.find('a[href="/prets?pret=12"]').exists()).toBe(false);
        expect(page.find('#fiche-document').text()).toContain('prêt n° 12');
    });
});

// ----- Dépôt d'un fichier ou d'un lot, essai de lecture -----
const ENREGISTRE_43 = {
    idDocument: 43,
    nomFichier: 'cni.png',
    typeDocument: 'Carte nationale d’identité',
    statutVerification: 'INCOMPLET',
    dateUpload: '2026-12-04',
    scoreConfiance: 91,
    champsConnus: { nom: 'MBALLA' },
    champsInconnus: {},
    erreurs: ['champ manquant: date_naissance']
};
const LOT = {
    fichiersRecus: 3,
    documentsEnregistres: 2,
    resultats: [
        { nomFichier: 'a.png', idDocument: 44, statutVerification: 'EN_ATTENTE', scoreConfiance: 88, erreur: null },
        { nomFichier: 'b.pdf', idDocument: 45, statutVerification: 'ECHEC_LECTURE', scoreConfiance: 0, erreur: null },
        { nomFichier: 'c.png', idDocument: null, statutVerification: null, scoreConfiance: null, erreur: 'Le prêt indiqué n’appartient pas à ce client.' }
    ]
};
const LOT_REFUSE = {
    fichiersRecus: 2,
    documentsEnregistres: 0,
    resultats: [
        { nomFichier: 'a.png', idDocument: null, statutVerification: null, scoreConfiance: null, erreur: 'Pret introuvable : 99' },
        { nomFichier: 'b.png', idDocument: null, statutVerification: null, scoreConfiance: null, erreur: 'Pret introuvable : 99' }
    ]
};
const ESSAI = { extraction: { texte: 'Nom : MBALLA', champsConnus: { nom: 'MBALLA' }, champsInconnus: {} }, erreurs: ['champ manquant: montant', 'champ manquant: date'], scoreConfiance: 87.5 };
const JEANNE_CHOISIE = { idClient: 5, nomComplet: 'Mballa Jeanne' };

function fichier(nom, taille = 1000) {
    const f = new File(['contenu'], nom);
    Object.defineProperty(f, 'size', { value: taille });
    return f;
}

async function choisirFichiers(id, fichiers) {
    const champ = ecran.find(`#${id}`);
    Object.defineProperty(champ.element, 'files', { value: fichiers, configurable: true });
    await champ.trigger('change');
    await flushPromises();
}

async function choisirClientDepot(client) {
    page.findAllComponents({ name: 'ChoixClient' })
        .find((c) => c.props('inputId') === 'client-depot')
        .vm.$emit('update:modelValue', client);
    await flushPromises();
}

async function cocher(prefixe, valeurs) {
    page.findAllComponents({ name: 'Checkbox' })
        .find((c) => c.props('inputId')?.startsWith(prefixe))
        .vm.$emit('update:modelValue', valeurs);
    await flushPromises();
}

async function envoyer(formulaire) {
    await ecran.find(formulaire).trigger('submit');
    await flushPromises();
}

describe('page Documents : dépôt et essai de lecture', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('pendant l’envoi, le bouton dit « Envoi en cours… » : la lecture vient après, en arrière-plan', async () => {
        let repondre;
        await ouvrir(SECRETARIAT, { 'POST /documents/upload': () => new Promise((fin) => (repondre = () => fin({ statut: 201, donnees: ENREGISTRE_43 }))) });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');

        const envoi = ecran.findAll('button').find((b) => b.attributes('form') === 'formulaire-depot');
        expect(envoi.text()).toBe('Envoi en cours…');
        repondre();
        await flushPromises();
        expect(envoi.text()).toBe('Envoyer');
    });

    it('dépose un fichier : paramètres remplis seulement, résultat de la lecture, liste rechargée', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/upload': { statut: 201, donnees: ENREGISTRE_43 } });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await cocher('requis-depot', ['nom', 'date_naissance']);
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');

        const [appel] = appelsA('POST /documents/upload');
        expect(appel.corps).toBeInstanceOf(FormData);
        expect(appel.corps.get('file').name).toBe('cni.png');
        expect(appel.corps.get('idClient')).toBe('5');
        expect(appel.corps.has('idPret')).toBe(false);
        expect(appel.corps.has('typeDocument')).toBe(false);
        expect(appel.corps.get('requis')).toBe('nom,date_naissance');
        expect(appel.delai).toBe(300_000);

        expect(ecran.text()).toContain('Document n° 43 enregistré');
        expect(ecran.find('a[href="/documents?document=43"]').exists()).toBe(true);
        expect(ecran.text()).toContain('91 / 100');
        expect(ecran.text()).toContain('Champs demandés et absents : Date de naissance.');
        expect(appelsA('GET /documents')).toHaveLength(2);
    });

    it('dépose un lot : le sort de chaque fichier', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/lot': { statut: 201, donnees: LOT } });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await ecran.find('#type-depot').setValue('Bulletin de salaire');
        page.findAllComponents({ name: 'InputNumber' })
            .find((c) => c.props('inputId') === 'pret-depot')
            .vm.$emit('update:modelValue', 12);
        await choisirFichiers('fichiers-depot', [fichier('a.png'), fichier('b.pdf'), fichier('c.png')]);
        await envoyer('#formulaire-depot');

        const [appel] = appelsA('POST /documents/lot');
        expect(appel.corps.getAll('fichiers').map((f) => f.name)).toEqual(['a.png', 'b.pdf', 'c.png']);
        expect(appel.corps.has('file')).toBe(false);
        expect(appel.corps.get('idPret')).toBe('12');
        expect(appel.corps.get('typeDocument')).toBe('Bulletin de salaire');
        expect(appel.corps.has('requis')).toBe(false);
        expect(appel.delai).toBe(300_000);

        const resultats = ecran.find('#resultat-lot');
        expect(resultats.text()).toContain('2 document(s) enregistré(s) sur 3 fichier(s).');
        const ligneLot = (nom) => resultats.findAll('li').find((l) => l.text().includes(nom));
        expect(ligneLot('a.png').find('a').attributes('href')).toBe('/documents?document=44');
        expect(ligneLot('a.png').text()).toContain('En attente');
        expect(ligneLot('a.png').text()).toContain('88');
        expect(ligneLot('b.pdf').text()).toContain('Illisible');
        expect(ligneLot('c.png').text()).toContain('Le prêt indiqué n’appartient pas à ce client.');
        expect(ligneLot('c.png').find('a').exists()).toBe(false);
    });

    it('dépôt : « Lecture en cours », puis le résultat de la lecture, sans recharger', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        let relectures = 0;
        const lu = { ...document_(43, 'INCOMPLET', 91, { nomFichier: 'cni.png' }), champsConnus: { nom: 'MBALLA' }, champsRequis: ['nom', 'date_naissance'], champsManquants: ['date_naissance'] };
        await ouvrir(SECRETARIAT, {
            'POST /documents/upload': { statut: 201, donnees: { ...ENREGISTRE_43, statutVerification: 'EN_LECTURE', scoreConfiance: null, champsConnus: {}, erreurs: [] } },
            'GET /documents/43': () => ({ donnees: relectures++ === 0 ? { ...lu, statutVerification: 'EN_LECTURE', scoreConfiance: null, champsConnus: {}, champsManquants: [] } : lu })
        });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await cocher('requis-depot', ['nom', 'date_naissance']);
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');
        expect(ecran.find('#resultat-depot').text()).toContain('Lecture en cours');

        await vi.advanceTimersByTimeAsync(4000);
        await flushPromises();
        const resultat = ecran.find('#resultat-depot').text();
        expect(resultat).toContain('Incomplet');
        expect(resultat).toContain('91 / 100');
        expect(resultat).toContain('Champs demandés et absents : Date de naissance.');
        vi.useRealTimers();
    });

    it('lot : chaque fichier passe de « Lecture en cours » à son résultat', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
        const lot = { ...LOT, resultats: LOT.resultats.map((r) => (r.idDocument === 44 ? { ...r, statutVerification: 'EN_LECTURE', scoreConfiance: null } : r)) };
        await ouvrir(SECRETARIAT, {
            'POST /documents/lot': { statut: 201, donnees: lot },
            'GET /documents/44': { donnees: document_(44, 'EN_ATTENTE', 88, { nomFichier: 'a.png' }) }
        });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await choisirFichiers('fichiers-depot', [fichier('a.png'), fichier('b.pdf'), fichier('c.png')]);
        await envoyer('#formulaire-depot');
        expect(ecran.find('#resultat-lot').text()).toContain('Lecture en cours');

        await vi.advanceTimersByTimeAsync(2000);
        await flushPromises();
        const resultat = ecran.find('#resultat-lot').text();
        expect(resultat).not.toContain('Lecture en cours');
        expect(resultat).toContain('Confiance : 88');
        expect(appelsA('GET /documents/45')).toHaveLength(0);
        vi.useRealTimers();
    });

    it('lot entièrement refusé : chaque erreur, aucun lien', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/lot': { statut: 200, donnees: LOT_REFUSE } });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await choisirFichiers('fichiers-depot', [fichier('a.png'), fichier('b.png')]);
        await envoyer('#formulaire-depot');

        const resultats = ecran.find('#resultat-lot');
        expect(resultats.text()).toContain('0 document(s) enregistré(s) sur 2 fichier(s).');
        expect(resultats.findAll('li').map((l) => l.text().includes('Pret introuvable : 99'))).toEqual([true, true]);
        expect(resultats.find('a').exists()).toBe(false);
    });

    it('refuse 21 fichiers, plus de 10 Mo ou un .docx sans rien envoyer', async () => {
        await ouvrir(SECRETARIAT);
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);

        await choisirFichiers(
            'fichiers-depot',
            Array.from({ length: 21 }, (_, i) => fichier(`p${i}.png`))
        );
        await envoyer('#formulaire-depot');
        expect(ecran.text()).toContain('Un envoi groupé contient au plus 20 fichiers.');

        await choisirFichiers('fichiers-depot', [fichier('a.png', 6_000_000), fichier('b.pdf', 4_000_001)]);
        await envoyer('#formulaire-depot');
        expect(ecran.text()).toContain('Les fichiers dépassent 10 Mo en tout : envoyez-les en plusieurs fois.');

        await choisirFichiers('fichiers-depot', [fichier('note.docx')]);
        await envoyer('#formulaire-depot');
        expect(ecran.text()).toContain('Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : note.docx.');

        expect(appelsA('POST /documents/upload')).toHaveLength(0);
        expect(appelsA('POST /documents/lot')).toHaveLength(0);
    });

    it('le client est obligatoire ; celui de l’adresse est prérempli', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/upload': { statut: 201, donnees: ENREGISTRE_43 } });
        await cliquer('Déposer des documents');
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');
        expect(ecran.find('#client-depot-erreur').text()).toContain('Choisissez le client du document.');
        expect(appelsA('POST /documents/upload')).toHaveLength(0);
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(SECRETARIAT, { 'POST /documents/upload': { statut: 201, donnees: ENREGISTRE_43 } }, '/documents?client=5');
        await cliquer('Déposer des documents');
        expect(
            page
                .findAllComponents({ name: 'ChoixClient' })
                .find((c) => c.props('inputId') === 'client-depot')
                .props('modelValue')
        ).toMatchObject({ idClient: 5 });
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');
        expect(appelsA('POST /documents/upload')[0].corps.get('idClient')).toBe('5');
    });

    it('un refus du serveur s’affiche', async () => {
        let fois = 0;
        await ouvrir(SECRETARIAT, {
            'POST /documents/upload': () =>
                ++fois === 1
                    ? { statut: 400, donnees: { erreur: 'Le client du document est obligatoire (paramètre idClient).', champs: { idClient: 'Le client du document est obligatoire (paramètre idClient).' } } }
                    : { statut: 404, donnees: { erreur: 'Pret introuvable : 99' } }
        });
        await cliquer('Déposer des documents');
        await choisirClientDepot(JEANNE_CHOISIE);
        await choisirFichiers('fichiers-depot', [fichier('cni.png')]);
        await envoyer('#formulaire-depot');
        expect(ecran.find('#client-depot-erreur').text()).toContain('Le client du document est obligatoire (paramètre idClient).');

        await envoyer('#formulaire-depot');
        expect(ecran.find('#formulaire-depot').text()).toContain('Pret introuvable : 99');
        expect(appelsA('GET /documents')).toHaveLength(1);
    });

    it('essai de lecture : nom, montant et date cochés, au moins un, « rien n’a été enregistré »', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/extraire': { donnees: ESSAI } });
        await cliquer('Essayer une lecture');
        expect(
            page
                .findAllComponents({ name: 'Checkbox' })
                .find((c) => c.props('inputId')?.startsWith('requis-essai'))
                .props('modelValue')
        ).toEqual(['nom', 'montant', 'date']);

        await choisirFichiers('fichier-essai', [fichier('cni.png')]);
        await envoyer('#formulaire-essai');
        const [appel] = appelsA('POST /documents/extraire');
        expect(appel.corps.get('fichier').name).toBe('cni.png');
        expect(appel.corps.get('requis')).toBe('nom,montant,date');
        expect(appel.delai).toBe(300_000);
        expect(ecran.text()).toContain('87,5 / 100');
        expect(ecran.text()).toContain('Champs demandés et absents : Montant, Date.');
        expect(ecran.text()).toContain('Rien n’a été enregistré.');
        expect(appelsA('GET /documents')).toHaveLength(1);

        await cocher('requis-essai', []);
        await envoyer('#formulaire-essai');
        expect(ecran.text()).toContain('Cochez au moins un champ à trouver.');
        expect(appelsA('POST /documents/extraire')).toHaveLength(1);
    });

    it('essai : un fichier abîmé est expliqué', async () => {
        await ouvrir(SECRETARIAT, { 'POST /documents/extraire': { statut: 500, donnees: { erreur: 'Une erreur interne s’est produite sur le serveur' } } });
        await cliquer('Essayer une lecture');
        await choisirFichiers('fichier-essai', [fichier('abime.pdf')]);
        await envoyer('#formulaire-essai');
        expect(ecran.find('#formulaire-essai').text()).toContain('La lecture de ce fichier a échoué : il est peut-être abîmé, ou d’un format que le serveur ne lit pas.');
    });
});
