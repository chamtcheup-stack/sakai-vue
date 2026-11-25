import { fauxServeur, jeton, profil, profilClient } from '@/essais/fauxServeur';
import router from '@/router';
import { brancherSession } from '@/service/http';
import { deconnecter, dernierEspace, ESPACE_CLIENT, estConnecte, raisonDeFin, session, terminer } from '@/service/session';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Connexion from './Connexion.vue';

let page;

async function ouvrir(chemin = '/connexion') {
    await router.push(chemin);
    page = mount(Connexion, { global: { plugins: [PrimeVue, router] } });
}

async function remplir(email, motDePasse) {
    await page.find('#email').setValue(email);
    await page.find('#mot-de-passe').setValue(motDePasse);
    await page.find('form').trigger('submit');
    await flushPromises();
}

const choisirPersonnel = () =>
    page
        .findAll('button')
        .find((b) => b.text() === 'Personnel')
        .trigger('click');

// Les pages se chargent à la demande : l'arrivée peut prendre un instant
const arriver = (adresse) => vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(adresse), { timeout: 5000 });

const serveur = (reponses = {}) =>
    fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-p') }),
        'GET /moi': { donnees: profilClient() },
        ...reponses
    });

describe('page de connexion', () => {
    beforeEach(() => {
        raisonDeFin.value = null;
        dernierEspace.value = ESPACE_CLIENT;
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });

    afterEach(() => {
        page.unmount();
        deconnecter();
    });

    it('demande l’adresse et le mot de passe avant d’appeler le serveur', async () => {
        const appels = serveur();
        await ouvrir();
        await remplir('  ', '');
        expect(page.text()).toContain('Saisissez votre adresse e-mail.');
        expect(page.text()).toContain('Saisissez votre mot de passe.');
        expect(appels).toEqual([]);
    });

    it('connecte un client dans son espace', async () => {
        const appels = serveur();
        await ouvrir();
        await remplir(' client@exemple.test ', 'secret-1');
        expect(appels[0]).toMatchObject({ cle: 'POST /auth/client/connexion', corps: { email: 'client@exemple.test', motDePasseSaisi: 'secret-1' } });
        expect(estConnecte.value).toBe(true);
        await arriver('/');
    });

    it('connecte le personnel dans le sien', async () => {
        const appels = serveur({ 'GET /moi': { donnees: profil('ROLE_ADMIN', ['GERER_UTILISATEURS']) } });
        await ouvrir();
        await choisirPersonnel();
        await remplir('essai@exemple.test', 'secret-1');
        expect(appels[0].cle).toBe('POST /auth/dashboard/connexion');
    });

    it('propose l’espace de la session précédente', async () => {
        const appels = serveur({ 'GET /moi': { donnees: profil('ROLE_ADMIN', ['GERER_UTILISATEURS']) } });
        await ouvrir();
        await choisirPersonnel();
        await remplir('essai@exemple.test', 'secret-1');
        page.unmount();
        deconnecter();
        await ouvrir();
        await remplir('essai@exemple.test', 'secret-1');
        expect(appels.filter((a) => a.cle === 'POST /auth/dashboard/connexion')).toHaveLength(2);
    });

    it('dit que les identifiants sont faux, sans préciser lequel, et vide le mot de passe', async () => {
        serveur({ 'POST /auth/client/connexion': { statut: 401, donnees: { erreur: 'Identifiants invalides' } } });
        await ouvrir();
        await remplir('client@exemple.test', 'faux');
        expect(page.text()).toContain('Adresse e-mail ou mot de passe incorrect.');
        expect(page.find('#mot-de-passe').element.value).toBe('');
        expect(page.find('#email').element.value).toBe('client@exemple.test');
        expect(estConnecte.value).toBe(false);
    });

    it('montre l’attente imposée par le serveur après trop d’essais', async () => {
        serveur({ 'POST /auth/client/connexion': { statut: 429, donnees: { erreur: 'Trop de tentatives : réessayez dans 15 minute(s).' } } });
        await ouvrir();
        await remplir('client@exemple.test', 'faux');
        expect(page.text()).toContain('réessayez dans 15 minute(s)');
    });

    it('dit que le serveur est arrêté', async () => {
        serveur({ 'POST /auth/client/connexion': { statut: 502 } });
        await ouvrir();
        await remplir('client@exemple.test', 'secret-1');
        expect(page.text()).toContain('Le serveur ne répond pas');
    });

    it('revient à la page demandée', async () => {
        serveur();
        await ouvrir('/connexion?retour=/virement');
        await remplir('client@exemple.test', 'secret-1');
        await arriver('/virement');
    });

    it.each(['https://pirate.test', '//pirate.test', '/\\pirate.test', 'javascript:alert(1)'])('n’obéit pas à une adresse de retour extérieure : %s', async (retour) => {
        serveur();
        await ouvrir(`/connexion?retour=${encodeURIComponent(retour)}`);
        await remplir('client@exemple.test', 'secret-1');
        await arriver('/');
    });

    it('affiche pourquoi la session précédente s’est arrêtée, mais pas un texte venu de l’adresse', async () => {
        raisonDeFin.value = 'Session fermée après une longue inactivité.';
        await ouvrir('/connexion?raison=Appelez%20le%20699');
        expect(page.text()).toContain('Session fermée après une longue inactivité.');
        expect(page.text()).not.toContain('699');
    });
});
