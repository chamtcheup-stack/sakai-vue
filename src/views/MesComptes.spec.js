import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, session, terminer } from '@/service/session';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import MesComptes from './MesComptes.vue';

const COURANT = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', dateOuverture: '2026-11-20', statut: 'ACTIF', idClient: 7, nomClient: 'Client Essai' };
const EPARGNE = { idCompte: 13, numeroCompte: 'CM0000000013', typeCompte: 'Épargne', solde: 25000, devise: 'XAF', dateOuverture: '2026-11-21', statut: 'BLOQUE', idClient: 7, nomClient: 'Client Essai' };
const ANCIEN = { idCompte: 14, numeroCompte: 'CM0000000014', typeCompte: 'Courant', solde: 0, devise: 'XAF', dateOuverture: '2025-01-05', statut: 'FERME', idClient: 7, nomClient: 'Client Essai' };

const releve = (compte) => ({
    compte,
    du: '2026-09-10',
    au: '2026-12-10',
    soldeDebut: 0,
    soldeFin: compte.solde,
    totalDebits: 0,
    totalCredits: compte.solde,
    nombreOperations: 1,
    operations: [{ idTransaction: 101, date: '2026-11-20T09:00:00', typeTransaction: 'Dépôt', libelle: 'Dépôt initial', sens: 'CREDIT', debit: null, credit: compte.solde, soldeApres: compte.solde, statut: 'VALIDEE' }]
});

const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(adresse, reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /comptes': { donnees: [COURANT, EPARGNE, ANCIEN], entetes: { 'x-total-count': '3' } },
        'GET /comptes/12/releve': { donnees: releve(COURANT) },
        'GET /comptes/13/releve': { donnees: releve(EPARGNE) },
        'GET /comptes/14/releve': { donnees: releve(ANCIEN) },
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mes-comptes', name: 'mesComptes', component: MesComptes },
            { path: '/virement', name: 'virement', component: vide },
            { path: '/mon-espace', name: 'espace', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(MesComptes, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const releves = () => appels.filter((a) => /^GET \/comptes\/\d+\/releve$/.test(a.cle));
const lien = (href) => page.findAll('a').find((a) => a.attributes('href') === href);

describe('mes comptes', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
    });

    it('liste ses comptes et montre le relevé du compte de l’adresse', async () => {
        await ouvrir('/mes-comptes?compte=12');
        expect(appelsA('GET /comptes')[0].params).toEqual({ taille: 50, tri: 'idCompte,asc' });
        const liste = simple(page.find('#liste-mes-comptes').text());
        for (const texte of ['Courant', 'CM0000000012', '150 000 FCFA', '20/11/2026', 'Actif', 'Épargne', 'CM0000000013', 'Bloqué', 'CM0000000014', 'Fermé']) {
            expect(liste).toContain(texte);
        }
        expect(lien('/mes-comptes?compte=13')).toBeDefined();
        expect(lien('/mes-comptes?compte=12').attributes('aria-current')).toBe('true');
        expect(releves().map((a) => a.cle)).toEqual(['GET /comptes/12/releve']);
        expect(page.text()).toContain('Relevé du compte CM0000000012');
    });

    it('un seul compte : son relevé d’office', async () => {
        await ouvrir('/mes-comptes', { 'GET /comptes': { donnees: [COURANT], entetes: { 'x-total-count': '1' } } });
        expect(releves().map((a) => a.cle)).toEqual(['GET /comptes/12/releve']);
        page.unmount();
        deconnecter();

        // Plusieurs comptes et aucun choisi : pas de relevé tant que le client n'a pas choisi
        await ouvrir('/mes-comptes');
        expect(releves()).toEqual([]);
        expect(page.text()).toContain('Choisissez un compte pour voir son relevé.');
    });

    it('compte bloqué : la note, sans virement', async () => {
        await ouvrir('/mes-comptes?compte=13');
        expect(page.text()).toContain('Ce compte est bloqué : aucune opération n’est possible. Adressez-vous à votre agence.');
        expect(
            page
                .findAll('a')
                .map((a) => a.attributes('href'))
                .filter((href) => href.startsWith('/virement'))
        ).toEqual([]);
        expect(releves().map((a) => a.cle)).toEqual(['GET /comptes/13/releve']);
    });

    it('compte fermé : la note', async () => {
        await ouvrir('/mes-comptes?compte=14');
        expect(page.text()).toContain('Ce compte est fermé ; son historique reste consultable.');
        expect(
            page
                .findAll('a')
                .map((a) => a.attributes('href'))
                .filter((href) => href.startsWith('/virement'))
        ).toEqual([]);
        expect(releves().map((a) => a.cle)).toEqual(['GET /comptes/14/releve']);
    });

    it('compte actif : le lien vers le virement', async () => {
        await ouvrir('/mes-comptes?compte=12');
        expect(lien('/virement?compte=12').text()).toContain('Faire un virement depuis ce compte');
        expect(page.text()).not.toContain('Ce compte est bloqué');
    });

    it('compte absent de sa liste : « Compte introuvable. », sans relevé demandé', async () => {
        await ouvrir('/mes-comptes?compte=99');
        expect(page.text()).toContain('Compte introuvable.');
        expect(simple(page.find('#liste-mes-comptes').text())).toContain('CM0000000012');
        expect(releves()).toEqual([]);
        page.unmount();
        deconnecter();

        await ouvrir('/mes-comptes?compte=abc');
        expect(page.text()).toContain('Compte introuvable.');
        expect(releves()).toEqual([]);
    });
});
