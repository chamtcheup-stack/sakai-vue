import { fauxServeur, jeton } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import MonCompte from './MonCompte.vue';

// La fenêtre s'ouvre hors du composant, dans le corps du document : on regarde tout l'écran
const ecran = new DOMWrapper(document.body);
let page;
let appels;

const PROFIL = {
    type: 'PERSONNEL',
    id: 3,
    email: 'awa@exemple.test',
    role: 'ROLE_ENGAGEMENTS',
    nomAffiche: 'Bello Awa',
    actionsDashboard: [],
    personnel: { nomUtilisateur: 'awa', poste: 'Analyste crédit', nomAgence: 'Agence Akwa', dateCreation: '2026-11-13' }
};

async function ouvrir(reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: PROFIL },
        'POST /moi/mot-de-passe': { statut: 204 },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'awa@exemple.test', 'secret-1');
    page = mount(MonCompte, { props: { visible: false }, global: { plugins: [PrimeVue, ToastService] }, attachTo: document.body });
    await page.setProps({ visible: true });
    await flushPromises();
    appels.length = 0;
}

async function saisir(actuel, nouveau, confirmation) {
    await ecran.find('#actuel').setValue(actuel);
    await ecran.find('#nouveau').setValue(nouveau);
    await ecran.find('#confirmation').setValue(confirmation);
    await ecran.find('#formulaire-mot-de-passe').trigger('submit');
    await flushPromises();
}

describe('fenêtre Mon compte', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));

    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('montre la fiche du compte', async () => {
        await ouvrir();
        const texte = ecran.text();
        for (const attendu of ['Bello Awa', 'awa@exemple.test', 'Engagements', 'Analyste crédit', 'Agence Akwa', '13/11/2026']) {
            expect(texte).toContain(attendu);
        }
    });

    it('refuse deux mots de passe différents sans appeler le serveur', async () => {
        await ouvrir();
        await saisir('Ancien-2026', 'Nouveau-2026', 'Nouveau-2027');
        expect(ecran.text()).toContain('Les deux mots de passe sont différents.');
        expect(appels).toEqual([]);
    });

    it('change le mot de passe, vide les champs et se ferme', async () => {
        await ouvrir();
        await saisir('Ancien-2026', 'Nouveau-2026', 'Nouveau-2026');
        expect(appels).toEqual([expect.objectContaining({ cle: 'POST /moi/mot-de-passe', corps: { motDePasseActuel: 'Ancien-2026', nouveauMotDePasse: 'Nouveau-2026' } })]);
        expect(page.emitted('update:visible').at(-1)).toEqual([false]);
        expect(ecran.find('#actuel').exists()).toBe(false); // fenêtre fermée
    });

    it('place l’erreur du serveur sous le bon champ', async () => {
        await ouvrir({ 'POST /moi/mot-de-passe': { statut: 400, donnees: { erreur: 'Mot de passe actuel incorrect', champs: { motDePasseActuel: 'Mot de passe actuel incorrect' } } } });
        await saisir('Faux-2026', 'Nouveau-2026', 'Nouveau-2026');
        expect(ecran.find('#actuel-erreur').text()).toContain('Mot de passe actuel incorrect');
        expect(page.emitted('update:visible')).toBeUndefined();
    });
});
