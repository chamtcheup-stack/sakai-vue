import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Guichet from './Guichet.vue';

const FINANCES = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS'];
const ADMIN = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'CONSULTER_FRAUDE', 'CONSULTER_MIGRATION'];

const COURANT = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', dateOuverture: '2026-11-20', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };
const RETRAIT = {
    idTransaction: 102,
    typeTransaction: 'Retrait',
    montant: 50000,
    dateTransaction: '2026-11-21T10:00:00',
    statut: 'VALIDEE',
    libelle: 'Retrait au guichet',
    idCompte: 12,
    numeroCompte: 'CM0000000012',
    idCompteContrepartie: null,
    sens: 'DEBIT'
};
const DEPOT = {
    idTransaction: 101,
    typeTransaction: 'Dépôt',
    montant: 200000,
    dateTransaction: '2026-11-20T09:00:00',
    statut: 'VALIDEE',
    libelle: 'Dépôt initial à l’ouverture du compte',
    idCompte: 12,
    numeroCompte: 'CM0000000012',
    idCompteContrepartie: null,
    sens: 'CREDIT'
};

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;
let router;

async function ouvrir(droits, reponses = {}, adresse = '/guichet?compte=12') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil(droits === ADMIN ? 'ROLE_ADMIN' : 'ROLE_FINANCES', droits, 4) },
        'GET /comptes/12': { donnees: COURANT },
        'GET /transactions': { donnees: [RETRAIT, DEPOT], entetes: { 'x-total-count': '2' } },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/guichet', name: 'guichet', component: Guichet },
            { path: '/comptes', name: 'comptes', component: vide },
            { path: '/clients', name: 'clients', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Guichet, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function envoyer(formulaire) {
    await ecran.find(formulaire).trigger('submit');
    await flushPromises();
}

async function saisirMontant(valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((s) => s.props('inputId') === 'montant-operation')
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function choisirOperation(type) {
    page.findAllComponents({ name: 'SelectButton' })
        .find((s) => s.attributes('aria-labelledby') === 'type-operation-libelle')
        .vm.$emit('update:modelValue', type);
    await flushPromises();
}

describe('page Guichet', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('dépôt confirmé puis reçu avec le nouveau solde', async () => {
        let depose = false;
        await ouvrir(FINANCES, {
            'GET /comptes/12': () => ({ donnees: { ...COURANT, solde: depose ? 200000 : 150000 } }),
            'POST /transactions': () => {
                depose = true;
                return { statut: 201, donnees: { ...DEPOT, idTransaction: 104, montant: 50000, dateTransaction: '2026-12-03T10:00:00', libelle: 'Apport en espèces' } };
            }
        });
        // ?compte=12 : le compte est déjà choisi, et la liste montre ses opérations
        expect(simple(page.find('#compte-guichet').text())).toContain('150 000 FCFA');
        for (const attendu of ['CM0000000012', 'Mballa Jeanne']) {
            expect(page.find('#compte-guichet').text()).toContain(attendu);
        }
        expect(appelsA('GET /transactions')[0].params).toMatchObject({ idCompte: 12, tri: 'dateTransaction,desc', page: 0 });

        await saisirMontant(50000);
        await page.find('#libelle-operation').setValue('Apport en espèces');
        await envoyer('#formulaire-operation');
        expect(appelsA('POST /transactions')).toEqual([]); // rien avant la confirmation
        expect(simple(page.text())).toContain('Dépôt de 50 000 FCFA sur le compte CM0000000012');

        await cliquer('Confirmer le dépôt');
        expect(appelsA('POST /transactions')[0].corps).toEqual({ compte: { idCompte: 12 }, typeTransaction: 'Dépôt', montant: 50000, libelle: 'Apport en espèces' });
        const recu = simple(page.find('#recu-operation').text());
        for (const attendu of ['Dépôt enregistré', 'n° 104', 'Nouveau solde', '200 000 FCFA']) {
            expect(recu).toContain(attendu);
        }
        expect(simple(page.find('#compte-guichet').text())).toContain('200 000 FCFA');
        expect(appelsA('GET /transactions')).toHaveLength(2); // la liste montre la nouvelle opération
        expect(bouton('Imprimer le reçu')).toBeTruthy();

        await cliquer('Nouvelle opération');
        expect(page.find('#formulaire-operation').exists()).toBe(true);
        expect(page.find('#recu-operation').exists()).toBe(false);
    });

    it('retrait refusé pour fonds insuffisants : le message du serveur s’affiche', async () => {
        const refus = 'Fonds insuffisants : solde de 150000.00 pour une opération de 900000.';
        await ouvrir(FINANCES, { 'POST /transactions': { statut: 400, donnees: { erreur: refus, erreurs: [refus], champs: { montant: refus } } } });
        await choisirOperation('Retrait');
        await saisirMontant(900000);
        await envoyer('#formulaire-operation');
        await cliquer('Confirmer le retrait');
        expect(appelsA('POST /transactions')[0].corps).toEqual({ compte: { idCompte: 12 }, typeTransaction: 'Retrait', montant: 900000 });
        expect(page.find('#montant-operation-erreur').text()).toContain(refus);
        expect(page.find('#recu-operation').exists()).toBe(false);
    });

    it('montant vide ou nul : refusé avant l’envoi', async () => {
        await ouvrir(FINANCES);
        await envoyer('#formulaire-operation');
        expect(page.find('#montant-operation-erreur').text()).toContain('Saisissez un montant supérieur à 0.');

        await saisirMontant(0);
        await envoyer('#formulaire-operation');
        expect(page.find('#montant-operation-erreur').text()).toContain('Saisissez un montant supérieur à 0.');
        expect(bouton('Confirmer le dépôt')).toBeUndefined();
        expect(appelsA('POST /transactions')).toEqual([]);
    });

    it('compte bloqué : aucune opération proposée, la raison est dite', async () => {
        await ouvrir(FINANCES, { 'GET /comptes/12': { donnees: { ...COURANT, statut: 'BLOQUE' } } });
        expect(page.find('#formulaire-operation').exists()).toBe(false);
        expect(page.text()).toContain('Le compte CM0000000012 est bloqué : il refuse toute opération jusqu’à son déblocage.');
        expect(page.find('a[href="/comptes?compte=12"]').exists()).toBe(true); // sa fiche, où les Finances le débloquent
    });

    it('annule une opération avec un motif obligatoire', async () => {
        await ouvrir(FINANCES, {
            'POST /transactions/102/annuler': {
                donnees: { annulees: [{ ...RETRAIT, statut: 'ANNULEE' }], compensations: [{ ...RETRAIT, idTransaction: 105, typeTransaction: 'Annulation', sens: 'CREDIT' }] }
            }
        });
        await cliquer('Annuler l’opération n° 102');
        await envoyer('#formulaire-annulation');
        expect(ecran.find('#motif-annulation-erreur').text()).toContain('Saisissez le motif de l’annulation');
        expect(appelsA('POST /transactions/102/annuler')).toEqual([]);

        await ecran.find('#motif-annulation').setValue('Erreur de saisie');
        await envoyer('#formulaire-annulation');
        expect(appelsA('POST /transactions/102/annuler')[0].corps).toEqual({ motif: 'Erreur de saisie' });
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
        expect(page.text()).toContain('Opération n° 102 annulée');
        expect(appelsA('GET /transactions')).toHaveLength(2); // la liste est relue
        expect(appelsA('GET /comptes/12')).toHaveLength(2); // et le solde du compte
    });

    it('l’administrateur voit les opérations sans pouvoir en saisir ni en annuler', async () => {
        await ouvrir(ADMIN);
        expect(page.find('#compte-guichet').exists()).toBe(true);
        expect(page.text()).toContain('Retrait au guichet');
        expect(page.find('#formulaire-operation').exists()).toBe(false);
        expect(page.text()).not.toContain('Nouvelle opération');
        const annuler = ecran.findAll('button').filter((b) => b.text().startsWith('Annuler') || (b.attributes('aria-label') ?? '').startsWith('Annuler'));
        expect(annuler).toEqual([]);
    });

    it('choisit un compte par son numéro ou son titulaire, et le met dans l’adresse', async () => {
        await ouvrir(FINANCES, { 'GET /comptes': { donnees: [COURANT], entetes: { 'x-total-count': '1' } } }, '/guichet');
        expect(page.find('#formulaire-operation').exists()).toBe(false); // aucun compte choisi
        expect(appelsA('GET /transactions')[0].params.idCompte).toBeUndefined(); // les opérations de tous les comptes

        const choix = page.findComponent({ name: 'AutoComplete' });
        choix.vm.$emit('complete', { query: ' mballa ' });
        await flushPromises();
        expect(appelsA('GET /comptes')[0].params).toEqual({ recherche: 'mballa', taille: 10 });

        choix.vm.$emit('update:modelValue', COURANT);
        await flushPromises();
        expect(String(router.currentRoute.value.query.compte)).toBe('12');
        expect(page.find('#formulaire-operation').exists()).toBe(true);
        expect(appelsA('GET /transactions').at(-1).params).toMatchObject({ idCompte: 12, page: 0 });
    });

    it('ne montre rien de l’analyse de fraude au guichet', async () => {
        await ouvrir(FINANCES);
        expect(page.html().toLowerCase()).not.toMatch(/fraude|suspect|risque/);
    });
});
