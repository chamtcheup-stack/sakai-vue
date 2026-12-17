import { fauxServeur, jeton, profil, profilClient } from '@/essais/fauxServeur';
import router from '@/router';
import { brancherSession } from '@/service/http';
import { deconnecter, dernierEspace, ESPACE_CLIENT, ESPACE_PERSONNEL, estConnecte, raisonDeFin, session, terminer } from '@/service/session';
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

// Les pages se chargent à la demande : l'arrivée peut prendre un instant
const arriver = (adresse) => vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(adresse), { timeout: 5000 });

// Les deux boutons du choix de l'espace
const espace = (libelle) => page.findAll('[role="group"] button').find((b) => b.text() === libelle);
const choisir = (libelle) => espace(libelle).trigger('click');
const PERSONNEL = 'Personnel de la banque';

const ADMIN = profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'GERER_UTILISATEURS']);
const FINANCES = profil('ROLE_FINANCES', ['INDICATEURS_PILOTAGE']);

const serveur = (reponses = {}) =>
    fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-p') }),
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: FINANCES },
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

    it('propose les deux espaces, Client d’abord', async () => {
        const appels = serveur({ 'GET /moi': { donnees: profilClient() } });
        await ouvrir();
        expect(page.find('[role="group"]').attributes('aria-label')).toBe('Espace');
        expect(page.findAll('[role="group"] button').map((b) => b.text())).toEqual(['Client', PERSONNEL]);
        expect(espace('Client').attributes('aria-pressed')).toBe('true');
        expect(espace(PERSONNEL).attributes('aria-pressed')).toBe('false');
        expect(page.text()).toContain('Vos comptes, vos virements et vos prêts, au même endroit.');
        expect(page.text()).toContain('Espace client : identifiez-vous avec l’adresse e-mail donnée à votre agence.');
        expect(page.text()).toContain('Après 5 essais incorrects, la connexion est bloquée 15 minutes. Mot de passe oublié : adressez-vous à votre agence.');
        expect(page.text()).not.toContain('Espace du personnel');
        await remplir(' client@exemple.test ', 'secret-1');
        expect(appels[0]).toMatchObject({ cle: 'POST /auth/client/connexion', corps: { email: 'client@exemple.test', motDePasseSaisi: 'secret-1' } });
        await arriver('/mon-espace');
    });

    it('espace du personnel : ses textes et sa route', async () => {
        const appels = serveur();
        await ouvrir();
        await choisir(PERSONNEL);
        expect(espace(PERSONNEL).attributes('aria-pressed')).toBe('true');
        expect(espace('Client').attributes('aria-pressed')).toBe('false');
        expect(page.text()).toContain('Supervision et chiffres de la banque, pour le personnel de la SCE.');
        expect(page.text()).toContain('Espace du personnel : identifiez-vous avec votre adresse e-mail professionnelle.');
        expect(page.text()).toContain('Mot de passe oublié : adressez-vous à l’administrateur.');
        expect(page.text()).not.toContain('Espace client');
        await remplir(' essai@exemple.test ', 'secret-1');
        expect(appels[0]).toMatchObject({ cle: 'POST /auth/dashboard/connexion', corps: { email: 'essai@exemple.test', motDePasseSaisi: 'secret-1' } });
        expect(estConnecte.value).toBe(true);
        await arriver('/sce');
    });

    it('présélectionne l’espace de la page demandée', async () => {
        serveur();
        await ouvrir(`/connexion?retour=${encodeURIComponent('/supervision?onglet=journal')}`);
        expect(espace(PERSONNEL).attributes('aria-pressed')).toBe('true');
        page.unmount();

        await ouvrir('/connexion?retour=/mon-espace');
        expect(espace('Client').attributes('aria-pressed')).toBe('true');
        // Un membre du personnel qui se connecte avec la page d'un client arrive sur sa propre page d'accueil
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'secret-1');
        await arriver('/sce');
    });

    it('sans page demandée, reprend le dernier espace utilisé', async () => {
        dernierEspace.value = ESPACE_PERSONNEL;
        await ouvrir();
        expect(espace(PERSONNEL).attributes('aria-pressed')).toBe('true');
        expect(page.text()).toContain('Espace du personnel');
        page.unmount();

        // Une adresse de retour qui n'est pas une page du site ne choisit rien
        await ouvrir('/connexion?retour=/nulle/part');
        expect(espace(PERSONNEL).attributes('aria-pressed')).toBe('true');
    });

    it('changer d’espace efface le message et garde la saisie', async () => {
        serveur({ 'POST /auth/client/connexion': { statut: 401, donnees: { erreur: 'Identifiants invalides' } } });
        await ouvrir();
        await remplir('essai@exemple.test', 'faux');
        expect(page.text()).toContain('Adresse e-mail ou mot de passe incorrect.');
        await page.find('#mot-de-passe').setValue('secret-2');
        await choisir(PERSONNEL);
        expect(page.text()).not.toContain('Adresse e-mail ou mot de passe incorrect.');
        expect(page.find('#email').element.value).toBe('essai@exemple.test');
        expect(page.find('#mot-de-passe').element.value).toBe('secret-2');

        // Les erreurs sous les champs s'effacent aussi
        await page.find('#email').setValue('');
        await page.find('form').trigger('submit');
        expect(page.text()).toContain('Saisissez votre adresse e-mail.');
        await choisir('Client');
        expect(page.text()).not.toContain('Saisissez votre adresse e-mail.');
    });

    it('envoie l’administrateur sur la supervision', async () => {
        serveur({ 'GET /moi': { donnees: ADMIN } });
        await ouvrir();
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'secret-1');
        await arriver('/supervision');
    });

    it('envoie les autres rôles sur la page de la SCE', async () => {
        serveur();
        await ouvrir();
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'secret-1');
        await arriver('/sce');
    });

    it('dit que les identifiants sont faux, sans préciser lequel, et vide le mot de passe', async () => {
        serveur({ 'POST /auth/dashboard/connexion': { statut: 401, donnees: { erreur: 'Identifiants invalides' } } });
        await ouvrir();
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'faux');
        expect(page.text()).toContain('Adresse e-mail ou mot de passe incorrect. Vérifiez aussi l’espace choisi : client ou personnel de la banque.');
        expect(page.find('#mot-de-passe').element.value).toBe('');
        expect(page.find('#email').element.value).toBe('essai@exemple.test');
        expect(estConnecte.value).toBe(false);
    });

    it('montre l’attente imposée par le serveur après trop d’essais', async () => {
        serveur({ 'POST /auth/dashboard/connexion': { statut: 429, donnees: { erreur: 'Trop de tentatives : réessayez dans 15 minute(s).' } } });
        await ouvrir();
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'faux');
        expect(page.text()).toContain('réessayez dans 15 minute(s)');
    });

    it('dit que le serveur est arrêté', async () => {
        serveur({ 'POST /auth/dashboard/connexion': { statut: 502 } });
        await ouvrir();
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'secret-1');
        expect(page.text()).toContain('Le serveur ne répond pas');
    });

    it('revient à la page demandée', async () => {
        serveur({ 'GET /moi': { donnees: ADMIN } });
        // La page demandée est du personnel : l'espace est déjà choisi
        await ouvrir('/connexion?retour=/sce');
        await remplir('essai@exemple.test', 'secret-1');
        await arriver('/sce');
    });

    it.each(['https://pirate.test', '//pirate.test', '/\\pirate.test', 'javascript:alert(1)'])('n’obéit pas à une adresse de retour extérieure : %s', async (retour) => {
        serveur();
        await ouvrir(`/connexion?retour=${encodeURIComponent(retour)}`);
        await choisir(PERSONNEL);
        await remplir('essai@exemple.test', 'secret-1');
        await arriver('/sce');
    });

    it('affiche pourquoi la session précédente s’est arrêtée, mais pas un texte venu de l’adresse', async () => {
        raisonDeFin.value = 'Session fermée après une longue inactivité.';
        await ouvrir('/connexion?raison=Appelez%20le%20699');
        expect(page.text()).toContain('Session fermée après une longue inactivité.');
        expect(page.text()).not.toContain('699');
    });
});
