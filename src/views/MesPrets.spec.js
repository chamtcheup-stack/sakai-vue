import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import MesPrets from './MesPrets.vue';

const PRET = {
    idPret: 9,
    numeroPret: 'PRT-2026-000009',
    montantAccorde: 300000,
    tauxApplique: 12,
    dureeMois: 3,
    dateOctroi: '2026-10-05',
    statut: 'ACTIF',
    idClient: 7,
    nomClient: 'Client Essai',
    idProduit: 1,
    nomProduit: 'Crédit conso',
    idCompteDeblocage: 14,
    numeroCompteDeblocage: 'CM0000000014',
    idEmployeValideur: 3,
    nomValideur: 'Fotso Serge'
};
const REMBOURSE = { ...PRET, idPret: 7, numeroPret: 'PRT-2025-000007', montantAccorde: 1000000, tauxApplique: 9.5, dureeMois: 12, dateOctroi: '2025-06-01', statut: 'REMBOURSE', idProduit: 2, nomProduit: 'Microcrédit PME' };

const echeance = (n, dateEcheance, montantPaye, statutPaiement) => ({
    idEcheance: 100 + n,
    numeroEcheance: n,
    dateEcheance,
    montantDu: 100000,
    montantPaye,
    statutPaiement,
    datePaiement: montantPaye ? dateEcheance : null,
    idPret: 9,
    numeroPret: 'PRT-2026-000009',
    idClient: 7,
    nomClient: 'Client Essai'
});
// Au 10 décembre 2026 : la n° 2 (5 décembre) est passée, payée en partie ; son statut enregistré dit encore « à venir »
const ECHEANCES = [echeance(1, '2026-11-05', 100000, 'PAYEE'), echeance(2, '2026-12-05', 40000, 'A_VENIR'), echeance(3, '2027-01-05', null, 'A_VENIR')];

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;
let routeur;

async function ouvrir(adresse = '/mes-prets', reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /prets': { donnees: [PRET, REMBOURSE], entetes: { 'x-total-count': '2' } },
        'GET /prets/9': { donnees: PRET },
        'GET /echeances/pret/9': { donnees: ECHEANCES },
        'GET /prets/7': { donnees: REMBOURSE },
        'GET /echeances/pret/7': { donnees: [] },
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    routeur = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mes-prets', name: 'mesPrets', component: MesPrets },
            { path: '/mes-comptes', name: 'mesComptes', component: vide },
            { path: '/mon-espace', name: 'espace', component: vide }
        ]
    });
    await routeur.push(adresse);
    page = mount(MesPrets, { global: { plugins: [PrimeVue, ToastService, routeur], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const lien = (href) => page.findAll('a').find((a) => a.attributes('href') === href);
const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const fiche = () => simple(page.find('#mon-pret').text());
const tuile = (libelle) => page.findAll('.tuile').find((t) => simple(t.find('.tuile-libelle').text()).trim() === libelle);
const valeur = (libelle) => simple(tuile(libelle).find('.tuile-valeur').text());

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

describe('mes prêts', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });
    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
        vi.useRealTimers();
    });

    it('liste ses prêts', async () => {
        await ouvrir();
        expect(appelsA('GET /prets')).toHaveLength(1);
        // Le serveur ne rend que les prêts du client connecté : aucun numéro de client n'est envoyé
        expect(appelsA('GET /prets')[0].params).toEqual({ page: 0, taille: 20, tri: 'idPret,desc' });
        const liste = simple(page.find('#liste-mes-prets').text());
        for (const attendu of [
            'Prêt PRT-2026-000009',
            'En cours',
            'Crédit conso',
            '300 000 FCFA · 12 % · 3 mois',
            'Accordé le 05/10/2026',
            'Prêt PRT-2025-000007',
            'Remboursé',
            'Microcrédit PME',
            '1 000 000 FCFA · 9,5 % · 12 mois',
            'Accordé le 01/06/2025'
        ]) {
            expect(liste).toContain(attendu);
        }
        expect(liste).not.toContain('Client Essai');
        expect(lien('/mes-prets?pret=7')).toBeDefined();
    });

    it('sans prêt : le message', async () => {
        await ouvrir('/mes-prets', { 'GET /prets': { donnees: [], entetes: { 'x-total-count': '0' } } });
        expect(simple(page.find('#liste-mes-prets').text())).toContain('Vous n’avez aucun prêt.');
    });

    it('fiche : résumé, échéancier, compte crédité, jamais de garanties ni de relances', async () => {
        await ouvrir('/mes-prets?pret=9');
        expect(page.find('#liste-mes-prets').isVisible()).toBe(false);
        expect(appelsA('GET /prets/9')).toHaveLength(1);
        expect(appelsA('GET /echeances/pret/9')).toHaveLength(1);
        for (const attendu of ['Prêt PRT-2026-000009', 'Accordé le 05/10/2026', 'En cours', 'Crédit conso', '300 000 FCFA', '12 %', '3 mois', 'Les paiements sont enregistrés par la banque.']) {
            expect(fiche()).toContain(attendu);
        }
        for (const libelle of ['Déjà payé', 'Reste dû', 'Prochaine échéance', 'Échéances en retard']) {
            expect(tuile(libelle), libelle).toBeDefined();
        }
        // Le compte crédité ouvre son relevé dans « Mes comptes »
        expect(lien('/mes-comptes?compte=14').text()).toContain('CM0000000014');
        // L'échéancier, sans encaissement
        expect(page.findAll('#echeancier tbody tr')).toHaveLength(3);
        expect(bouton('Encaisser')).toBeUndefined();
        // Ni garanties, ni relances, ni le nom de qui a accordé le prêt : réservés au personnel
        expect(appels.filter((a) => /garanties|relances/.test(a.cle))).toEqual([]);
        expect(fiche()).not.toMatch(/garantie|relance|Fotso/i);

        await cliquer('Retour à mes prêts');
        expect(routeur.currentRoute.value.query).toEqual({});
        expect(page.find('#liste-mes-prets').isVisible()).toBe(true);
    });

    it('échéance en partie payée et passée : en retard, pour son reste', async () => {
        await ouvrir('/mes-prets?pret=9');
        expect(valeur('Déjà payé')).toBe('140 000 FCFA');
        expect(valeur('Reste dû')).toBe('160 000 FCFA');
        expect(valeur('Prochaine échéance')).toBe('05/12/2026');
        expect(simple(tuile('Prochaine échéance').text())).toContain('60 000 FCFA');
        expect(valeur('Échéances en retard')).toBe('1');
        expect(tuile('Échéances en retard').find('.statut-critique').exists()).toBe(true);
        // Dans l'échéancier aussi, la n° 2 est en retard
        expect(simple(page.findAll('#echeancier tbody tr')[1].text())).toContain('En retard');
    });

    it('prêt remboursé : pas de prochaine échéance, aucun retard', async () => {
        await ouvrir('/mes-prets?pret=7');
        expect(valeur('Prochaine échéance')).toBe('—');
        expect(valeur('Échéances en retard')).toBe('0');
        expect(tuile('Échéances en retard').find('.statut-critique').exists()).toBe(false);
        expect(fiche()).toContain('Remboursé');
    });

    it('prêt introuvable : le message, et le retour', async () => {
        await ouvrir('/mes-prets?pret=99');
        expect(fiche()).toContain('Ce prêt n’existe pas, ou plus.');
        expect(appelsA('GET /echeances/pret/99')).toHaveLength(0);
        await cliquer('Retour à mes prêts');
        expect(routeur.currentRoute.value.query).toEqual({});
    });

    it('échéancier illisible : le message, puis Réessayer', async () => {
        let lectures = 0;
        await ouvrir('/mes-prets?pret=9', { 'GET /echeances/pret/9': () => (++lectures === 1 ? { statut: 500, donnees: { erreur: 'Erreur interne' } } : { donnees: ECHEANCES }) });
        expect(fiche()).toContain('Erreur interne');
        // Sans échéancier, pas de chiffres : « Reste dû 0 FCFA » tromperait le client
        expect(tuile('Reste dû')).toBeUndefined();
        await cliquer('Réessayer');
        expect(lectures).toBe(2);
        expect(valeur('Reste dû')).toBe('160 000 FCFA');
        expect(fiche()).not.toContain('Erreur interne');
    });
});
