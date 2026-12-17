import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Clients from './Clients.vue';

const SECRETARIAT = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'GERER_CLIENTS', 'CONSULTER_COMPTES', 'GERER_AGENCES'];
const ADMIN = ['CONSULTER_MIGRATION', 'CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'REINITIALISER_MOT_DE_PASSE_CLIENT', 'GERER_AGENCES'];
const COMMUNICATION = ['CONSULTER_CLIENTS'];

const JEANNE = {
    idClient: 5,
    typeClient: 'Particulier',
    nom: 'Mballa',
    prenom: 'Jeanne',
    nomComplet: 'Mballa Jeanne',
    dateNaissanceCreation: '1990-04-12',
    email: 'jeanne@exemple.test',
    telephone: '699000001',
    adresse: 'Rue Joss',
    ville: 'Douala',
    dateInscription: '2026-11-20',
    revenuMensuel: 350000,
    chargesMensuelles: 90000,
    idAgence: 1,
    nomAgence: 'Agence Akwa',
    idConseiller: 10,
    nomConseiller: 'Bello Awa'
};
const KRIBI = {
    idClient: 6,
    typeClient: 'Entreprise',
    nom: 'Kribi Bois SARL',
    prenom: null,
    nomComplet: 'Kribi Bois SARL',
    email: 'contact@kribibois.test',
    ville: 'Kribi',
    dateInscription: '2026-11-21',
    revenuMensuel: 2000000,
    chargesMensuelles: 800000,
    idAgence: 2,
    nomAgence: 'Agence Centre'
};
// Ce que le serveur rend à qui n'a pas CONSULTER_REVENUS
const sansRevenus = (client) => ({ ...client, revenuMensuel: null, chargesMensuelles: null });

const COMPTES_DE_JEANNE = [
    { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' },
    { idCompte: 13, numeroCompte: 'CM0000000013', typeCompte: 'Épargne', solde: 0, devise: 'XAF', statut: 'BLOQUE', idClient: 5, nomClient: 'Mballa Jeanne' }
];
const AGENCES = [
    { idAgence: 1, nomAgence: 'Agence Akwa', ville: 'Douala' },
    { idAgence: 2, nomAgence: 'Agence Centre', ville: 'Yaoundé' }
];
const EMPLOYES = [
    { idEmploye: 10, nom: 'Bello', prenom: 'Awa', poste: 'Conseillère', agence: AGENCES[0] },
    { idEmploye: 11, nom: 'Kana', prenom: 'Paul', poste: 'Comptable', agence: AGENCES[1] }
];

// Les fenêtres s'ouvrent hors de la page, dans le corps du document : on regarde tout l'écran
const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\u00a0\u202f]/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}, adresse = '/clients') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_SECRETARIAT', droits, 3) },
        'GET /clients': { donnees: [JEANNE, KRIBI], entetes: { 'x-total-count': '2' } },
        'GET /sce/presentation': { donnees: { agences: AGENCES.map(({ nomAgence, ville }) => ({ nom: nomAgence, ville })), produits: [] } },
        'GET /clients/5': { donnees: JEANNE },
        'GET /comptes': { donnees: COMPTES_DE_JEANNE, entetes: { 'x-total-count': '2' } },
        'GET /agences': { donnees: AGENCES },
        'GET /employes': { donnees: EMPLOYES },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/clients', name: 'clients', component: Clients },
            { path: '/comptes', name: 'comptes', component: vide },
            { path: '/guichet', name: 'guichet', component: vide },
            { path: '/demandes-pret', name: 'demandes', component: vide },
            { path: '/prets', name: 'prets', component: vide },
            { path: '/documents', name: 'documents', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Clients, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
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

async function choisir(id, valeur) {
    page.findAllComponents({ name: 'Select' })
        .find((s) => s.props('labelId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function saisirMontant(id, valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((s) => s.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('page Clients', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('liste les clients page par page et cherche par le texte saisi', async () => {
        await ouvrir(SECRETARIAT, { 'GET /clients': { donnees: [JEANNE, KRIBI], entetes: { 'x-total-count': '45' } } });
        expect(page.text()).toContain('45 clients');
        expect(page.text()).toContain('Recherche des clients de la SCE, leur fiche et leurs comptes.');
        expect(page.text()).toContain('Mballa Jeanne');
        expect(page.text()).toContain('Kribi Bois SARL');
        expect(appelsA('GET /clients')[0].params).toMatchObject({ page: 0, taille: 20 });

        await page.find('#recherche-clients').setValue('mballa');
        await page.find('form[role="search"]').trigger('submit');
        await flushPromises();
        expect(appelsA('GET /clients').at(-1).params).toMatchObject({ page: 0, taille: 20, recherche: 'mballa' });

        page.findComponent({ name: 'DataTable' }).vm.$emit('page', { first: 20, rows: 20 });
        await flushPromises();
        expect(appelsA('GET /clients').at(-1).params).toMatchObject({ page: 1, recherche: 'mballa' });
    });

    it('cache revenus et charges sans CONSULTER_REVENUS, et le bouton d’inscription sans GERER_CLIENTS', async () => {
        await ouvrir(COMMUNICATION, { 'GET /clients': { donnees: [sansRevenus(JEANNE)] }, 'GET /clients/5': { donnees: sansRevenus(JEANNE) } }, '/clients?client=5');
        // La fiche reste lisible…
        expect(ecran.text()).toContain('Mballa Jeanne');
        expect(ecran.text()).toContain('jeanne@exemple.test');
        // … sans revenus ni charges, sans aucune action, et sans les comptes (pas de CONSULTER_COMPTES)
        expect(ecran.text()).not.toMatch(/Revenu|Charges/);
        expect(bouton('Inscrire un client')).toBeUndefined();
        expect(bouton('Modifier la fiche')).toBeUndefined();
        expect(bouton('Nouveau mot de passe')).toBeUndefined();
        expect(appelsA('GET /comptes')).toEqual([]);
    });

    it('inscrit un client : l’erreur du serveur s’affiche sous son champ', async () => {
        let refuser = true;
        await ouvrir(SECRETARIAT, {
            'POST /clients': () =>
                refuser
                    ? { statut: 400, donnees: { erreur: 'Données invalides', champs: { email: 'Un client utilise déjà cette adresse e-mail.' } } }
                    : { statut: 201, donnees: { ...JEANNE, idClient: 9, nom: 'Essomba', prenom: 'Paul', nomComplet: 'Essomba Paul' } },
            'GET /clients/9': { donnees: { ...JEANNE, idClient: 9, nom: 'Essomba', prenom: 'Paul', nomComplet: 'Essomba Paul' } }
        });
        await cliquer('Inscrire un client');

        // Contrôle avant l'envoi : l'agence est obligatoire
        await ecran.find('#nom-client').setValue(' Essomba ');
        await ecran.find('#prenom-client').setValue('Paul');
        await envoyer('#formulaire-client');
        expect(ecran.text()).toContain('Choisissez l’agence du client.');
        expect(appelsA('POST /clients')).toEqual([]);

        await choisir('agence-client', 1);
        await choisir('conseiller-client', 10);
        await ecran.find('#email-client').setValue('paul@exemple.test');
        await saisirMontant('revenu-client', 250000);
        await saisirMontant('charges-client', 60000);
        await envoyer('#formulaire-client');
        const premier = appelsA('POST /clients')[0];
        expect(premier.corps).toMatchObject({
            typeClient: 'Particulier',
            nom: 'Essomba',
            prenom: 'Paul',
            email: 'paul@exemple.test',
            agence: { idAgence: 1 },
            conseiller: { idEmploye: 10 },
            revenuMensuel: 250000,
            chargesMensuelles: 60000
        });
        expect(premier.corps).not.toHaveProperty('numeroPieceIdentite');
        expect(ecran.find('#email-client-erreur').text()).toContain('Un client utilise déjà cette adresse e-mail.');
        expect(ecran.find('#nom-client').element.value).toBe(' Essomba '); // la saisie est gardée

        refuser = false;
        await ecran.find('#piece-client').setValue('CNI 112233');
        await envoyer('#formulaire-client');
        expect(appelsA('POST /clients').at(-1).corps.numeroPieceIdentite).toBe('CNI 112233');
        expect(ecran.find('#formulaire-client').exists()).toBe(false);
        expect(appelsA('GET /clients')).toHaveLength(2); // liste rechargée
        expect(appelsA('GET /clients/9')).toHaveLength(1); // et la fiche du nouveau client ouverte
    });

    it('une entreprise a une raison sociale et une date de création, sans prénom', async () => {
        await ouvrir(SECRETARIAT, { 'POST /clients': { statut: 201, donnees: { ...KRIBI, idClient: 7 } }, 'GET /clients/7': { donnees: { ...KRIBI, idClient: 7 } } });
        await cliquer('Inscrire un client');
        await ecran
            .findAll('[role="radio"], .p-togglebutton')
            .find((b) => b.text() === 'Entreprise')
            .trigger('click');
        await flushPromises();
        expect(ecran.text()).toContain('Raison sociale');
        expect(ecran.text()).toContain('Date de création');
        expect(ecran.find('#prenom-client').exists()).toBe(false);
        await ecran.find('#nom-client').setValue('Kribi Bois SARL');
        await choisir('agence-client', 2);
        await envoyer('#formulaire-client');
        expect(appelsA('POST /clients')[0].corps).toMatchObject({ typeClient: 'Entreprise', nom: 'Kribi Bois SARL', prenom: '' });
    });

    it('ouvre la fiche d’un client avec ses comptes', async () => {
        await ouvrir(SECRETARIAT, {}, '/clients?client=5');
        expect(appelsA('GET /clients/5')).toHaveLength(1);
        expect(appelsA('GET /comptes')[0].params).toMatchObject({ idClient: 5 });
        const texte = simple(ecran.text());
        for (const attendu of ['Mballa Jeanne', 'Agence Akwa', 'Bello Awa', '350 000 FCFA', 'CM0000000012', '150 000 FCFA', 'Bloqué']) {
            expect(texte).toContain(attendu);
        }
        expect(page.find('a[href="/comptes?compte=12"]').exists()).toBe(true);
        expect(page.find('a[href="/comptes?client=5"]').exists()).toBe(true);
        expect(bouton('Modifier la fiche')).toBeTruthy();

        // Retour à la liste, gardée telle quelle : elle n'est pas redemandée au serveur
        await cliquer('Retour à la liste');
        expect(page.find('#fiche-client').exists()).toBe(false);
        expect(page.find('#liste-clients').isVisible()).toBe(true);
        expect(appelsA('GET /clients')).toHaveLength(1);
    });

    it('mène aux documents du client, pour qui peut les lire', async () => {
        await ouvrir([...SECRETARIAT, 'CONSULTER_DOCUMENTS', 'VERIFIER_DOCUMENTS'], {}, '/clients?client=5');
        expect(page.find('a[href="/documents?client=5"]').text()).toBe('Ses documents');
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS'], {}, '/clients?client=5');
        expect(page.find('a[href="/documents?client=5"]').exists()).toBe(false);
    });

    it('mène aux demandes de prêt et aux prêts du client, pour qui peut les lire', async () => {
        await ouvrir(['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS'], {}, '/clients?client=5');
        expect(page.find('a[href="/demandes-pret?client=5"]').text()).toBe('Ses demandes de prêt');
        expect(page.find('a[href="/prets?client=5"]').text()).toBe('Ses prêts');
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(SECRETARIAT, {}, '/clients?client=5');
        expect(page.find('a[href="/demandes-pret?client=5"]').exists()).toBe(false);
        expect(page.find('a[href="/prets?client=5"]').exists()).toBe(false);
    });

    it('seul l’administrateur donne un nouveau mot de passe à un client', async () => {
        await ouvrir(SECRETARIAT, {}, '/clients?client=5');
        expect(bouton('Nouveau mot de passe')).toBeUndefined();
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';

        await ouvrir(ADMIN, { 'POST /clients/5/mot-de-passe': { statut: 204 } }, '/clients?client=5');
        expect(bouton('Modifier la fiche')).toBeUndefined(); // l'administrateur lit seulement la fiche
        await cliquer('Nouveau mot de passe');
        await ecran.find('#mot-de-passe-client').setValue('Nouveau-2026');
        await envoyer('#formulaire-mot-de-passe');
        expect(appelsA('POST /clients/5/mot-de-passe')[0].corps).toEqual({ nouveauMotDePasse: 'Nouveau-2026' });
        expect(ecran.text()).toContain('Nouveau mot de passe enregistré');
    });

    it('n’a aucun bouton pour supprimer', async () => {
        await ouvrir(SECRETARIAT, {}, '/clients?client=5');
        expect(ecran.html().toLowerCase()).not.toMatch(/supprim|pi-trash/);
    });
});
