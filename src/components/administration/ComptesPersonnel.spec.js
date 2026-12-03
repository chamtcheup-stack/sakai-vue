import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ComptesPersonnel from './ComptesPersonnel.vue';

const ROLES = [
    { idRole: 1, nomRole: 'ROLE_ADMIN' },
    { idRole: 2, nomRole: 'ROLE_ENGAGEMENTS' },
    { idRole: 3, nomRole: 'ROLE_FINANCES' },
    { idRole: 4, nomRole: 'ROLE_SYSTEME' },
    { idRole: 5, nomRole: 'ROLE_AGENT' },
    { idRole: 6, nomRole: 'ROLE_CLIENT' }
];
const EMPLOYES = [
    { idEmploye: 10, prenom: 'Awa', nom: 'Bello', poste: 'Analyste', agence: { nomAgence: 'Agence Akwa' } },
    { idEmploye: 11, prenom: 'Paul', nom: 'Kana', poste: 'Comptable', agence: null }
];
const COMPTES = [
    { idUtilisateur: 1, nomUtilisateur: 'admin', email: 'admin@exemple.test', dateCreation: '2026-11-12', statut: 'ACTIF', role: ROLES[0], employe: null },
    { idUtilisateur: 2, nomUtilisateur: 'awa', email: 'awa@exemple.test', dateCreation: '2026-11-13', statut: 'ACTIF', role: ROLES[1], employe: EMPLOYES[0] },
    { idUtilisateur: 3, nomUtilisateur: 'systeme', email: null, dateCreation: '2026-11-13', statut: 'ACTIF', role: ROLES[3], employe: null },
    { idUtilisateur: 4, nomUtilisateur: 'parti', email: 'parti@exemple.test', dateCreation: '2026-11-13', statut: 'inactif', role: ROLES[2], employe: null }
];

// La fenêtre de saisie s'ouvre hors de la page, dans le corps du document : on regarde tout l'écran
const ecran = new DOMWrapper(document.body);
let page;
let appels;

async function ouvrir(reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_ADMIN', ['GERER_UTILISATEURS'], 1) },
        'GET /utilisateurs': { donnees: COMPTES },
        'GET /roles': { donnees: ROLES },
        'GET /employes': { donnees: EMPLOYES },
        'POST /utilisateurs': { statut: 201, donnees: {} },
        'PUT /utilisateurs/1': { donnees: {} },
        'PUT /utilisateurs/2': { donnees: {} },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'admin@exemple.test', 'secret-1');
    page = mount(ComptesPersonnel, { global: { plugins: [PrimeVue, ToastService] }, attachTo: document.body });
    await flushPromises();
    appels.length = 0;
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function envoyer() {
    await ecran.find('form').trigger('submit');
    await flushPromises();
}

const liste = (id) => page.findAllComponents({ name: 'Select' }).find((s) => s.props('labelId') === id);
const libelles = (id) =>
    liste(id)
        .props('options')
        .map((o) => o.libelle);

async function choisir(id, valeur) {
    liste(id).vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('comptes du personnel (supervision)', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('liste les comptes, leur rôle en clair et leur état', async () => {
        await ouvrir();
        const texte = ecran.text();
        for (const attendu of ['awa@exemple.test', 'Engagements', 'Bello Awa', 'Compte technique', 'Désactivé', '13/11/2026']) {
            expect(texte).toContain(attendu);
        }
    });

    it('n’a aucun bouton pour supprimer', async () => {
        await ouvrir();
        expect(ecran.html().toLowerCase()).not.toMatch(/supprim|pi-trash/);
    });

    it('ne laisse pas modifier le compte technique', async () => {
        await ouvrir();
        expect(bouton('Modifier awa')).toBeTruthy();
        expect(bouton('Modifier systeme')).toBeUndefined();
    });

    it('ne propose que les rôles du personnel, et les employés encore libres', async () => {
        await ouvrir();
        await cliquer('Nouveau compte');
        expect(libelles('role')).toEqual(['Administration', 'Engagements', 'Finances et comptabilité']);
        expect(libelles('employe')).toEqual(['Kana Paul · Comptable']);
    });

    it('garde son propre employé dans la liste en modification', async () => {
        await ouvrir();
        await cliquer('Modifier awa');
        expect(libelles('employe')).toEqual(['Bello Awa · Analyste · Agence Akwa', 'Kana Paul · Comptable']);
    });

    it('demande les champs obligatoires avant d’appeler le serveur', async () => {
        await ouvrir();
        await cliquer('Nouveau compte');
        await envoyer();
        for (const attendu of ['Le nom d’utilisateur est obligatoire.', 'elle sert à se connecter', 'Choisissez un rôle.', 'Le mot de passe est obligatoire.']) {
            expect(ecran.text()).toContain(attendu);
        }
        expect(appels).toEqual([]);
        // Corriger un champ efface son erreur, et seulement la sienne
        await ecran.find('#nom').setValue('paul');
        await flushPromises();
        expect(ecran.text()).not.toContain('Le nom d’utilisateur est obligatoire.');
        expect(ecran.text()).toContain('Choisissez un rôle.');
    });

    it('crée un compte, puis recharge la liste', async () => {
        await ouvrir();
        await cliquer('Nouveau compte');
        await ecran.find('#nom').setValue(' paul ');
        await ecran.find('#email-compte').setValue(' paul@exemple.test ');
        await ecran.find('#mot-de-passe-compte').setValue('Provisoire-1');
        await choisir('role', 3);
        await choisir('employe', 11);
        await envoyer();
        expect(appels[0]).toMatchObject({
            cle: 'POST /utilisateurs',
            corps: { nomUtilisateur: 'paul', email: 'paul@exemple.test', statut: 'ACTIF', role: { idRole: 3 }, employe: { idEmploye: 11 }, motDePasseHache: 'Provisoire-1' }
        });
        expect(appels.slice(1).map((a) => a.cle)).toEqual(['GET /utilisateurs', 'GET /roles', 'GET /employes']);
    });

    it('prévient qu’un compte Engagements sans employé ne pourra ni accorder de prêt ni relancer d’impayé', async () => {
        await ouvrir();
        await cliquer('Nouveau compte');
        expect(ecran.find('#employe-aide').text()).toBe('La personne qui utilise ce compte. Facultatif, sauf pour accorder des prêts et relancer les impayés.');
        await choisir('role', 2);
        expect(ecran.text()).toContain('Sans employé, ce compte ne pourra ni accorder de prêt ni relancer d’impayé.');
        await choisir('employe', 11);
        expect(ecran.text()).not.toContain('Sans employé');
    });

    it('modifie sans toucher au mot de passe ni à la date de création', async () => {
        await ouvrir();
        await cliquer('Modifier awa');
        await ecran.find('#email-compte').setValue('nouvelle@exemple.test');
        await envoyer();
        expect(appels[0].cle).toBe('PUT /utilisateurs/2');
        expect(appels[0].corps).toEqual({ nomUtilisateur: 'awa', email: 'nouvelle@exemple.test', statut: 'ACTIF', dateCreation: '2026-11-13', role: { idRole: 2 }, employe: { idEmploye: 10 } });
    });

    it('ne laisse pas un administrateur changer son rôle ni se désactiver', async () => {
        await ouvrir();
        await cliquer('Modifier admin');
        expect(liste('role').props('disabled')).toBe(true);
        expect(page.findComponent({ name: 'ToggleSwitch' }).props('disabled')).toBe(true);
    });

    it('montre sous le bon champ l’erreur du serveur, et garde la saisie', async () => {
        await ouvrir({ 'PUT /utilisateurs/2': { statut: 400, donnees: { erreur: 'Déjà utilisée', champs: { email: 'Un utilisateur utilise déjà cette adresse e-mail.' } } } });
        await cliquer('Modifier awa');
        await envoyer();
        expect(ecran.find('#email-compte-erreur').text()).toContain('Un utilisateur utilise déjà cette adresse e-mail.');
        expect(ecran.find('#email-compte').element.value).toBe('awa@exemple.test');
    });

    it('explique une liste impossible à charger, et permet de réessayer', async () => {
        await ouvrir({ 'GET /roles': { statut: 503, donnees: { erreur: 'Base injoignable' } } });
        expect(ecran.text()).toContain('Base injoignable');
        expect(bouton('Nouveau compte').attributes('disabled')).toBeDefined();
        await cliquer('Réessayer');
        expect(appels.map((a) => a.cle)).toContain('GET /roles');
    });
});
