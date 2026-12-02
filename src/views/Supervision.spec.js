import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Supervision from './Supervision.vue';

// Le direct est remplacé : chaque ouverture est notée, et le test joue le rôle du serveur
const direct = vi.hoisted(() => ({ ouverts: [] }));
vi.mock('@/service/tempsReel', () => ({
    ouvrirTempsReel: (url, jeton, sujets, options) => {
        const connexion = { url, jeton, sujets, options, ferme: false, fermer: () => (connexion.ferme = true) };
        direct.ouverts.push(connexion);
        return connexion;
    }
}));

const TOUT = ['CONSULTER_MIGRATION', 'VERIFIER_MIGRATION', 'CONSULTER_JOURNAL', 'COMPARER_DONNEES', 'GERER_UTILISATEURS', 'CONSULTER_ALERTES', 'TRAITER_ALERTES', 'DETECTER_ANOMALIES', 'CONSULTER_AUDIT', 'CONSULTER_FRAUDE'];

const MIGRATION = {
    derniereVerification: '2026-11-28T10:00:00',
    cloudConfigure: true,
    statistiques: { total: 4, nbTermine: 3, nbErreur: 1, nbEnCours: 0 },
    tauxAvancement: 75,
    tables: [
        { nomTable: 'clients', statut: 'ERREUR', nbLignesLocal: 120, nbLignesCloud: 100, message: 'Écart de 20 lignes' },
        { nomTable: 'comptes', statut: 'TERMINE', nbLignesLocal: 80, nbLignesCloud: 80, message: null }
    ]
};
const alerte = (idAlerte, type, message) => ({ idAlerte, type, message, reference: `ref-${idAlerte}`, dateCreation: '2026-11-28T09:00:00', dateEnvoi: null });
const ALERTES = () => ({ enAttente: [alerte(1, 'migration_erreur', 'Table clients : écart')], parTypeEnAttente: { migration_erreur: 1 }, envoyees: [], parType: { migration_erreur: 1 } });
const LIAISON = { etat: 'CONNECTEE', depuis: '2026-11-28T08:00:00', essais: 0, prochainEssai: null, motif: null, secoursHttp: false, operationsEnAttente: 0 };

let page;
let appels;

async function ouvrir(droits = TOUT, reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_ADMIN', droits) },
        'GET /dashboard/migration': { donnees: MIGRATION },
        'GET /dashboard/alertes': () => ({ donnees: ALERTES() }),
        'GET /fraude/connexion-ml': { donnees: LIAISON },
        'GET /journal-connexions': { donnees: { elements: [], numeroPage: 0, taillePage: 1, totalElements: 2, totalPages: 2 } },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'admin@exemple.test', 'secret-1');
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/supervision', component: Supervision }] });
    await router.push('/supervision');
    page = mount(Supervision, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const tuile = (libelle) => page.findAll('.tuile').find((t) => t.text().includes(libelle));
const derniereConnexion = () => direct.ouverts.at(-1);

describe('supervision', () => {
    beforeEach(() => {
        direct.ouverts.length = 0;
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });

    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('montre les chiffres clés : migration, alertes, service d’apprentissage, connexions refusées', async () => {
        await ouvrir();
        expect(tuile('Avancement de la migration').text()).toContain('75 %');
        expect(tuile('Avancement de la migration').text()).toContain('1 table(s) en erreur');
        expect(tuile('Alertes techniques en attente').text()).toContain('1');
        expect(tuile('Service d’apprentissage').text()).toContain('Ouverte');
        expect(tuile('Connexions refusées').text()).toContain('4');
        expect(tuile('Connexions refusées').text()).toContain('2 bloquée(s)');
        // L'état de chaque table, avec un libellé et pas seulement une couleur
        expect(page.text()).toContain('clients');
        expect(page.text()).toContain('Erreur');
        expect(page.text()).toContain('Écart de 20 lignes');
    });

    it('n’affiche que les onglets permis', async () => {
        await ouvrir(TOUT.filter((d) => !['GERER_UTILISATEURS', 'CONSULTER_AUDIT'].includes(d)));
        const onglets = page.findAll('[role="tab"]').map((o) => o.text());
        expect(onglets).toEqual(['Migration', 'Journal des opérations', 'Alertes techniques']);
        expect(tuile('Connexions refusées')).toBeUndefined();
        // Aucun appel pour un onglet non permis : ni les connexions, ni les comptes
        expect(appels.map((a) => a.cle)).not.toContain('GET /journal-connexions');
        expect(appels.map((a) => a.cle)).not.toContain('GET /utilisateurs');
    });

    it('s’abonne en direct aux alertes techniques et à la liaison, et les affiche', async () => {
        await ouvrir();
        const { sujets, url } = derniereConnexion();
        expect(url).toBe('/api/temps-reel');
        expect(Object.keys(sujets).sort()).toEqual(['/topic/dashboard/alertes', '/topic/fraude/connexion-ml']);

        sujets['/topic/dashboard/alertes']({ evenement: 'alerte_dashboard', alerte: alerte(2, 'document_suspect', 'Bulletin peu lisible') });
        await flushPromises();
        expect(tuile('Alertes techniques en attente').text()).toContain('2');
        await page
            .findAll('[role="tab"]')
            .find((o) => o.text() === 'Alertes techniques')
            .trigger('click');
        await flushPromises();
        expect(page.text()).toContain('Bulletin peu lisible');
        expect(page.text()).toContain('Document peu fiable'); // le type en clair

        sujets['/topic/dashboard/alertes']({ evenement: 'notification_dashboard', alerte: { ...alerte(1, 'migration_erreur', 'Table clients : écart'), dateEnvoi: '2026-11-28T10:05:00' } });
        await flushPromises();
        expect(tuile('Alertes techniques en attente').text()).toContain('1');
        expect(tuile('Alertes techniques en attente').text()).toContain('1 notifiée(s) récemment');
        expect(page.text()).toContain('Traiter la file (1)');

        sujets['/topic/fraude/connexion-ml']({ evenement: 'connexion', connexion: { ...LIAISON, etat: 'COUPEE', motif: 'Service arrêté', operationsEnAttente: 12 } });
        await flushPromises();
        expect(tuile('Service d’apprentissage').text()).toContain('Coupée');
        expect(tuile('Service d’apprentissage').text()).toContain('12 opération(s) à reprendre');
        expect(tuile('Service d’apprentissage').text()).toContain('Service arrêté');
    });

    it('ne s’abonne qu’aux sujets permis', async () => {
        await ouvrir(['CONSULTER_MIGRATION', 'CONSULTER_ALERTES']);
        expect(Object.keys(derniereConnexion().sujets)).toEqual(['/topic/dashboard/alertes']);
    });

    it('relit tout après une coupure du direct, pas à la première ouverture', async () => {
        await ouvrir();
        const lectures = () => appels.filter((a) => a.cle === 'GET /dashboard/migration').length;
        expect(lectures()).toBe(1);
        derniereConnexion().options.surOuverture();
        await flushPromises();
        expect(lectures()).toBe(1);
        derniereConnexion().options.surFermeture({ prochainEssai: 1000, raison: '' });
        await flushPromises();
        expect(page.text()).toContain('Direct coupé');
        derniereConnexion().options.surOuverture();
        await flushPromises();
        expect(lectures()).toBe(2);
        expect(page.text()).toContain('En direct');
    });

    it('ferme le direct en quittant la page', async () => {
        await ouvrir();
        page.unmount();
        page = null;
        expect(derniereConnexion().ferme).toBe(true);
    });

    it('un bloc en erreur n’empêche pas d’afficher les autres', async () => {
        await ouvrir(TOUT, { 'GET /fraude/connexion-ml': { statut: 500, donnees: { erreur: 'Erreur interne' } } });
        expect(page.text()).toContain('Service d’apprentissage :');
        expect(tuile('Avancement de la migration').text()).toContain('75 %');
    });

    it('vérifie la migration à la demande et met les chiffres à jour', async () => {
        const apres = { ...MIGRATION, statistiques: { total: 4, nbTermine: 4, nbErreur: 0, nbEnCours: 0 }, tauxAvancement: 100 };
        await ouvrir(TOUT, { 'POST /dashboard/migration/verifier': { donnees: apres } });
        await page
            .findAll('button')
            .find((b) => b.text() === 'Vérifier maintenant')
            .trigger('click');
        await flushPromises();
        expect(appels.map((a) => a.cle)).toContain('POST /dashboard/migration/verifier');
        expect(tuile('Avancement de la migration').text()).toContain('100 %');
        expect(tuile('Avancement de la migration').text()).toContain('À jour');
    });

    it('sans base cloud configurée, le dit et ne propose pas de vérifier', async () => {
        await ouvrir(TOUT, { 'GET /dashboard/migration': { donnees: { ...MIGRATION, cloudConfigure: false, tables: [] } } });
        expect(page.text()).toContain('La base cloud n’est pas encore configurée');
        expect(
            page
                .findAll('button')
                .find((b) => b.text() === 'Vérifier maintenant')
                .attributes('disabled')
        ).toBeDefined();
        expect(tuile('Avancement de la migration').text()).toContain('Cloud non configuré');
    });
});
