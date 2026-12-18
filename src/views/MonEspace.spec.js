import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { dateHeure } from '@/service/format';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, session, terminer } from '@/service/session';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import MonEspace from './MonEspace.vue';

const COURANT = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', dateOuverture: '2026-11-20', statut: 'ACTIF', idClient: 7, nomClient: 'Client Essai' };
const EPARGNE = { idCompte: 13, numeroCompte: 'CM0000000013', typeCompte: 'Épargne', solde: 25000, devise: 'XAF', dateOuverture: '2026-11-21', statut: 'BLOQUE', idClient: 7, nomClient: 'Client Essai' };
const OPERATIONS = [
    {
        idTransaction: 301,
        typeTransaction: 'Virement',
        montant: 50000,
        dateTransaction: '2026-12-09T10:30:00',
        statut: 'VALIDEE',
        libelle: 'Virement vers CM0000000099',
        idCompte: 12,
        numeroCompte: 'CM0000000012',
        idCompteContrepartie: 99,
        sens: 'DEBIT'
    },
    { idTransaction: 300, typeTransaction: 'Dépôt', montant: 200000, dateTransaction: '2026-12-08T09:00:00', statut: 'ANNULEE', libelle: 'Dépôt au guichet', idCompte: 12, numeroCompte: 'CM0000000012', idCompteContrepartie: null, sens: 'CREDIT' }
];

// Crédit : par ordre d'octroi, comme le serveur les rend ici
const PRET = { idPret: 9, numeroPret: 'PRT-2026-000009', montantAccorde: 300000, tauxApplique: 12, dureeMois: 3, dateOctroi: '2026-10-05', statut: 'ACTIF', nomProduit: 'Crédit conso' };
const SANS_STATUT = { ...PRET, idPret: 8, numeroPret: 'PRT-2026-000008', statut: null };
const REMBOURSE = { ...PRET, idPret: 7, numeroPret: 'PRT-2025-000007', statut: 'REMBOURSE' };
const echeance = (idPret, n, dateEcheance, montantPaye, statutPaiement) => ({ idEcheance: idPret * 100 + n, numeroEcheance: n, dateEcheance, montantDu: 100000, montantPaye, statutPaiement, idPret });
// Au 10 décembre 2026 : la n° 2 du prêt 9 est passée et payée en partie ; deux échéances du prêt 8 sont passées
const ECHEANCES_9 = [echeance(9, 1, '2026-11-05', 100000, 'PAYEE'), echeance(9, 2, '2026-12-05', 40000, 'A_VENIR'), echeance(9, 3, '2027-01-05', null, 'A_VENIR')];
const ECHEANCES_8 = [echeance(8, 1, '2026-10-01', null, 'EN_RETARD'), echeance(8, 2, '2026-11-01', null, 'A_VENIR'), echeance(8, 3, '2027-01-01', null, 'A_VENIR')];
// Documents : trois à vérifier (dont un sans statut et un illisible), un rejeté, un validé
const DOCUMENTS = [
    { idDocument: 44, statutVerification: 'EN_ATTENTE' },
    { idDocument: 43, statutVerification: null },
    { idDocument: 42, statutVerification: 'ECHEC_LECTURE' },
    { idDocument: 41, statutVerification: 'REJETE', motifRejet: 'Pièce expirée' },
    { idDocument: 40, statutVerification: 'VALIDE' }
];

const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /comptes': { donnees: [COURANT, EPARGNE], entetes: { 'x-total-count': '2' } },
        'GET /transactions': { donnees: OPERATIONS, entetes: { 'x-total-count': '2' } },
        // Une seule demande rendue (taille 1) : le nombre est dans l'en-tête
        'GET /demandes-pret': { donnees: [{ idDemande: 5, statut: 'EN_ATTENTE' }], entetes: { 'x-total-count': '2' } },
        'GET /prets': { donnees: [REMBOURSE, SANS_STATUT, PRET], entetes: { 'x-total-count': '3' } },
        'GET /echeances/pret/8': { donnees: ECHEANCES_8 },
        'GET /echeances/pret/9': { donnees: ECHEANCES_9 },
        'GET /documents': { donnees: DOCUMENTS },
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mon-espace', name: 'espace', component: MonEspace },
            { path: '/mes-comptes', name: 'mesComptes', component: vide },
            { path: '/virement', name: 'virement', component: vide },
            { path: '/mes-demandes', name: 'mesDemandes', component: vide },
            { path: '/mes-prets', name: 'mesPrets', component: vide },
            { path: '/mes-documents', name: 'mesDocuments', component: vide }
        ]
    });
    await router.push('/mon-espace');
    page = mount(MonEspace, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const liens = () => page.findAll('a').map((a) => a.attributes('href'));
const cadre = (id) => page.find(`#${id}`);

describe('accueil du client', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
    });

    it('salue le client et montre ses comptes avec leur total', async () => {
        await ouvrir();
        expect(page.find('h1').text()).toBe('Bonjour, Client Essai');
        expect(appelsA('GET /comptes')[0].params).toEqual({ taille: 50, tri: 'idCompte,asc' });
        const comptes = simple(cadre('comptes-accueil').text());
        expect(comptes).toContain('Courant');
        expect(comptes).toContain('CM0000000012');
        expect(comptes).toContain('150 000 FCFA');
        expect(comptes).toContain('Épargne');
        expect(comptes).toContain('25 000 FCFA');
        // Le statut ne s'affiche que pour un compte qui n'est pas actif
        expect(comptes).toContain('Bloqué');
        expect(comptes).not.toContain('Actif');
        expect(comptes).toContain('Total de vos comptes : 175 000 FCFA');
        expect(liens()).toEqual(expect.arrayContaining(['/mes-comptes?compte=12', '/mes-comptes?compte=13']));
    });

    it('dernières opérations signées, avec « Annulée »', async () => {
        await ouvrir();
        expect(appelsA('GET /transactions')[0].params).toEqual({ taille: 5, tri: 'dateTransaction,desc' });
        const operations = simple(cadre('operations-accueil').text());
        expect(operations).toContain(simple(dateHeure('2026-12-09T10:30:00')));
        expect(operations).toContain('Virement vers CM0000000099');
        expect(operations).toContain('CM0000000012');
        expect(operations).toContain('− 50 000 FCFA');
        expect(operations).toContain('+ 200 000 FCFA');
        expect(operations).toContain('Annulée');
        expect(operations).not.toContain('Validée');
        expect(
            cadre('operations-accueil')
                .findAll('a')
                .map((a) => [a.text(), a.attributes('href')])
        ).toContainEqual(['Voir mes comptes', '/mes-comptes']);
    });

    it('sans compte : le message de l’agence, sans raccourci de virement', async () => {
        await ouvrir({
            'GET /comptes': { donnees: [], entetes: { 'x-total-count': '0' } },
            'GET /transactions': { donnees: [], entetes: { 'x-total-count': '0' } }
        });
        expect(cadre('comptes-accueil').text()).toContain('Vous n’avez encore aucun compte : adressez-vous à votre agence pour en ouvrir un.');
        expect(cadre('operations-accueil').text()).toContain('Aucune opération pour l’instant.');
        expect(page.text()).not.toContain('Total de vos comptes');
        expect(liens()).not.toContain('/virement');
    });

    it('un cadre en erreur n’empêche pas l’autre', async () => {
        await ouvrir({ 'GET /transactions': { statut: 500 } });
        expect(cadre('operations-accueil').text()).toContain('Le serveur ne répond pas');
        expect(simple(cadre('comptes-accueil').text())).toContain('150 000 FCFA');
        page.unmount();
        deconnecter();

        await ouvrir({ 'GET /comptes': { statut: 500 } });
        expect(cadre('comptes-accueil').text()).toContain('Le serveur ne répond pas');
        expect(cadre('operations-accueil').text()).toContain('Virement vers CM0000000099');
    });

    it('le raccourci de virement seulement avec un compte actif', async () => {
        await ouvrir();
        expect(
            page
                .findAll('a')
                .find((a) => a.attributes('href') === '/virement')
                ?.text()
        ).toContain('Faire un virement');
        page.unmount();
        deconnecter();

        await ouvrir({ 'GET /comptes': { donnees: [EPARGNE, { ...COURANT, statut: 'FERME' }], entetes: { 'x-total-count': '2' } } });
        expect(liens()).not.toContain('/virement');
    });
});

describe('accueil du client : crédit et documents', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });
    afterEach(() => {
        page.unmount();
        deconnecter();
        vi.useRealTimers();
    });

    const lignePret = (numero) =>
        cadre('credit-accueil')
            .findAll('li')
            .find((l) => l.text().includes(numero));

    it('mon crédit : demandes en attente, prochaine échéance et retards de chaque prêt en cours', async () => {
        await ouvrir();
        expect(appelsA('GET /demandes-pret')[0].params).toEqual({ statut: 'EN_ATTENTE', taille: 1 });
        expect(appelsA('GET /prets')[0].params).toEqual({ taille: 50, tri: 'idPret,asc' });
        const credit = simple(cadre('credit-accueil').text());
        expect(credit).toContain('Demandes en attente : 2');
        expect(cadre('credit-accueil').find('a[href="/mes-demandes"]').exists()).toBe(true);
        // Échéance en partie payée et passée : la prochaine, pour son reste, et en retard
        expect(credit).toContain('Prêt PRT-2026-000009 : prochaine échéance le 05/12/2026, 60 000 FCFA');
        expect(simple(lignePret('PRT-2026-000009').find('.statut-critique').text())).toBe('1 échéance en retard');
        // Un prêt sans statut est en cours
        expect(credit).toContain('Prêt PRT-2026-000008 : prochaine échéance le 01/10/2026, 100 000 FCFA');
        expect(simple(lignePret('PRT-2026-000008').find('.statut-critique').text())).toBe('2 échéances en retard');
        // Chaque prêt ouvre sa fiche
        expect(lignePret('PRT-2026-000009').find('a').attributes('href')).toBe('/mes-prets?pret=9');
    });

    it('un prêt remboursé n’apparaît pas ; sans prêt : le message', async () => {
        await ouvrir({ 'GET /echeances/pret/9': { donnees: [echeance(9, 1, '2027-01-05', null, 'A_VENIR')] } });
        expect(simple(cadre('credit-accueil').text())).not.toContain('PRT-2025-000007');
        expect(appelsA('GET /echeances/pret/7')).toHaveLength(0);
        // À jour : pas de retard signalé
        expect(lignePret('PRT-2026-000009').find('.statut-critique').exists()).toBe(false);
        page.unmount();
        deconnecter();

        await ouvrir({
            'GET /demandes-pret': { donnees: [], entetes: { 'x-total-count': '0' } },
            'GET /prets': { donnees: [REMBOURSE], entetes: { 'x-total-count': '1' } }
        });
        const credit = simple(cadre('credit-accueil').text());
        expect(credit).toContain('Demandes en attente : 0');
        expect(credit).toContain('Aucun prêt en cours.');
    });

    it('mes documents : en attente et rejetés', async () => {
        await ouvrir();
        // Le serveur ne rend que les documents du client connecté : aucun paramètre
        expect(appelsA('GET /documents')[0].params).toBeUndefined();
        const documents = simple(cadre('documents-accueil').text());
        expect(documents).toContain('En attente de vérification : 3');
        expect(documents).toContain('Rejetés : 1');
        expect(cadre('documents-accueil').find('a[href="/mes-documents"]').exists()).toBe(true);
    });

    it('mes documents : un document encore en lecture compte comme en attente', async () => {
        await ouvrir({
            'GET /documents': {
                donnees: [
                    { idDocument: 60, statutVerification: 'EN_LECTURE' },
                    { idDocument: 61, statutVerification: 'VALIDE' }
                ]
            }
        });
        expect(simple(cadre('documents-accueil').text())).toContain('En attente de vérification : 1');
    });

    it('les cadres du crédit et des documents en erreur n’empêchent pas les comptes', async () => {
        await ouvrir({ 'GET /prets': { statut: 500 }, 'GET /documents': { statut: 500 } });
        expect(cadre('credit-accueil').text()).toContain('Le serveur ne répond pas');
        expect(cadre('documents-accueil').text()).toContain('Le serveur ne répond pas');
        expect(simple(cadre('comptes-accueil').text())).toContain('150 000 FCFA');
        expect(cadre('operations-accueil').text()).toContain('Virement vers CM0000000099');
    });

    it('raccourcis : demander un prêt et déposer un document', async () => {
        const raccourci = (texte) =>
            page
                .findAll('a')
                .find((a) => a.text().includes(texte))
                ?.attributes('href');
        await ouvrir();
        expect(raccourci('Demander un prêt')).toBe('/mes-demandes?nouvelle=1');
        expect(raccourci('Déposer un document')).toBe('/mes-documents?deposer=1');
        page.unmount();
        deconnecter();

        // Sans compte aussi : ni la demande ni le dépôt ne passent par un compte
        await ouvrir({ 'GET /comptes': { donnees: [], entetes: { 'x-total-count': '0' } } });
        expect(raccourci('Demander un prêt')).toBe('/mes-demandes?nouvelle=1');
        expect(raccourci('Déposer un document')).toBe('/mes-documents?deposer=1');
    });
});
