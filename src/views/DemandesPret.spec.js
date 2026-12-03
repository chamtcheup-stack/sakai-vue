import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import DemandesPret from './DemandesPret.vue';

const ENGAGEMENTS = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'DECIDER_DEMANDES', 'CONSULTER_PRETS', 'GERER_PRETS', 'CONSULTER_PRODUITS'];
const FINANCES = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'ENCAISSER_ECHEANCES', 'CONSULTER_PRODUITS'];
const ADMIN = ['CONSULTER_MIGRATION', 'CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_PRODUITS'];

const EN_ATTENTE = {
    idDemande: 4,
    dateDemande: '2026-11-28',
    montantSouhaite: 200000,
    dureeSouhaiteeMois: 6,
    motif: 'Achat d’un congélateur',
    statut: 'EN_ATTENTE',
    idClient: 5,
    nomClient: 'Mballa Jeanne',
    idProduit: 1,
    nomProduit: 'Crédit conso',
    idPret: null,
    motifDecision: null,
    dateDecision: null
};
const PLUS_ANCIENNE = { ...EN_ATTENTE, idDemande: 3, dateDemande: '2026-11-20', montantSouhaite: 1000000, dureeSouhaiteeMois: 12, idClient: 6, nomClient: 'Kribi Bois SARL', motif: 'Fonds de roulement' };
const ACCORDEE = { ...EN_ATTENTE, statut: 'VALIDE', idPret: 9, dateDecision: '2026-12-03' };
const PRODUIT = { idProduit: 1, nomProduit: 'Crédit conso', typeProduit: 'Consommation', tauxInteret: 12, dureeMinMois: 6, dureeMaxMois: 36, montantMin: 100000, montantMax: 2000000 };
const ELIGIBLE = { eligible: true, motif: 'Demande éligible', mensualite: 34509.68, tauxEndettement: 16.9, limiteEndettement: 33, mensualitesEnCours: 0 };
const NON_ELIGIBLE = {
    eligible: false,
    motif: 'Prêt refusé : le taux d’endettement calculé (34,67 %) dépasse la limite autorisée de 33 %. Il compte les mensualités des prêts en cours du client (34 510 FCFA par mois).',
    mensualite: 88848.79,
    tauxEndettement: 34.67,
    limiteEndettement: 33,
    mensualitesEnCours: 34509.68
};
const COMPTES_DE_JEANNE = [
    { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' },
    { idCompte: 14, numeroCompte: 'CM0000000014', typeCompte: 'Épargne', solde: 20000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' }
];
const PRET = {
    idPret: 9,
    numeroPret: 'PRT-2026-000009',
    montantAccorde: 200000,
    tauxApplique: 12,
    dureeMois: 6,
    dateOctroi: '2026-12-03',
    statut: 'ACTIF',
    idClient: 5,
    nomClient: 'Mballa Jeanne',
    idProduit: 1,
    nomProduit: 'Crédit conso',
    idCompteDeblocage: 14,
    numeroCompteDeblocage: 'CM0000000014',
    idEmployeValideur: 3,
    nomValideur: 'Fotso Serge'
};
const JEANNE = { idClient: 5, nomComplet: 'Mballa Jeanne' };

// Les chiffres par statut se lisent dans X-Total-Count d'une page d'une ligne
const PAR_STATUT = { EN_ATTENTE: '2', VALIDE: '7', REFUSEE: '3' };
const listeDemandes = (appel) => (appel.params?.taille === 1 ? { donnees: [], entetes: { 'x-total-count': PAR_STATUT[appel.params.statut] ?? '0' } } : { donnees: [PLUS_ANCIENNE, EN_ATTENTE], entetes: { 'x-total-count': '2' } });

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}, adresse = '/demandes-pret') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_ENGAGEMENTS', droits, 3) },
        'GET /demandes-pret': listeDemandes,
        'GET /demandes-pret/4': { donnees: EN_ATTENTE },
        'GET /demandes-pret/4/eligibilite': { donnees: ELIGIBLE },
        'GET /produits-pret/1': { donnees: PRODUIT },
        'GET /comptes': { donnees: COMPTES_DE_JEANNE, entetes: { 'x-total-count': '2' } },
        'GET /clients/5': { donnees: JEANNE },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/demandes-pret', name: 'demandes', component: DemandesPret },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/comptes', name: 'comptes', component: vide },
            { path: '/prets', name: 'prets', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(DemandesPret, { global: { plugins: [PrimeVue, ToastService, router], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

function fermer() {
    page.unmount();
    deconnecter();
    document.body.innerHTML = '';
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const appelsListe = () => appelsA('GET /demandes-pret').filter((a) => a.params?.taille !== 1);
const appelsChiffres = () => appelsA('GET /demandes-pret').filter((a) => a.params?.taille === 1);
const tuile = (libelle) =>
    page
        .findAll('.tuile')
        .find((t) => t.find('.tuile-libelle').text() === libelle)
        ?.find('.tuile-valeur')
        .text();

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

describe('page Demandes de prêt', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('liste les demandes en attente, la plus ancienne d’abord, et compte par statut', async () => {
        await ouvrir(ENGAGEMENTS);
        expect(appelsListe()[0].params).toMatchObject({ page: 0, statut: 'EN_ATTENTE', tri: 'dateDemande,asc' });
        expect(
            appelsChiffres()
                .map((a) => a.params.statut)
                .sort()
        ).toEqual(['EN_ATTENTE', 'REFUSEE', 'VALIDE']);
        expect([tuile('En attente'), tuile('Accordées'), tuile('Refusées')]).toEqual(['2', '7', '3']);
        const texte = simple(page.text());
        for (const attendu of ['Kribi Bois SARL', '1 000 000 FCFA', '12 mois', 'Mballa Jeanne', '200 000 FCFA', 'Crédit conso', 'En attente']) {
            expect(texte).toContain(attendu);
        }

        // Un autre statut : la plus récente d'abord
        await choisir('statut-demandes', 'VALIDE');
        expect(appelsListe().at(-1).params).toMatchObject({ page: 0, statut: 'VALIDE', tri: 'dateDemande,desc' });
        await choisir('statut-demandes', null);
        expect(appelsListe().at(-1).params).toMatchObject({ tri: 'dateDemande,desc' });
        expect(appelsListe().at(-1).params).not.toHaveProperty('statut');
    });

    it('filtre par client depuis l’adresse', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/demandes-pret?client=5');
        expect(appelsListe()[0].params).toMatchObject({ idClient: 5, statut: 'EN_ATTENTE' });
        appelsChiffres().forEach((a) => expect(a.params).toMatchObject({ idClient: 5 }));
        expect(simple(page.text())).toContain('Client : Mballa Jeanne');
    });

    it('fiche : éligibilité chiffrée', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/demandes-pret?demande=4');
        expect(appelsA('GET /demandes-pret/4')).toHaveLength(1);
        expect(appelsA('GET /produits-pret/1')).toHaveLength(1);
        expect(appelsA('GET /demandes-pret/4/eligibilite')).toHaveLength(1);
        const texte = simple(ecran.text());
        for (const attendu of ['Demande n° 4', 'Mballa Jeanne', 'Crédit conso', '100 000 FCFA à 2 000 000 FCFA', '6 à 36 mois', 'Achat d’un congélateur', 'Éligible', '34 510 FCFA', '16,90 %', '33 %']) {
            expect(texte).toContain(attendu);
        }
        expect(page.find('a[href="/clients?client=5"]').exists()).toBe(true);
        expect(page.find('#liste-demandes').isVisible()).toBe(false);
    });

    it('accorde le prêt sur un compte du client : récapitulatif, confirmation, liens vers le prêt et le relevé', async () => {
        let accordee = false;
        await ouvrir(
            ENGAGEMENTS,
            {
                'GET /demandes-pret/4': () => ({ donnees: accordee ? ACCORDEE : EN_ATTENTE }),
                'POST /demandes-pret/4/octroyer': () => {
                    accordee = true;
                    return { statut: 201, donnees: PRET };
                }
            },
            '/demandes-pret?demande=4'
        );
        await cliquer('Accorder le prêt');
        expect(appelsA('GET /comptes')[0].params).toMatchObject({ idClient: 5, statut: 'ACTIF', taille: 50 });
        const recapitulatif = simple(ecran.find('#formulaire-octroi').text());
        for (const attendu of ['Mballa Jeanne', '200 000 FCFA', '6 mois', '34 510 FCFA']) {
            expect(recapitulatif).toContain(attendu);
        }
        expect(simple(ecran.text())).toContain('CM0000000012 · Courant · 150 000 FCFA');

        await choisir('compte-octroi', 14);
        await envoyer('#formulaire-octroi');
        expect(appelsA('POST /demandes-pret/4/octroyer')[0].corps).toEqual({ idCompteDeblocage: 14 });
        const texte = simple(ecran.text());
        expect(texte).toContain('Prêt PRT-2026-000009 accordé : 200 000 FCFA versés sur le compte CM0000000014.');
        expect(page.find('a[href="/prets?pret=9"]').exists()).toBe(true);
        expect(page.find('a[href="/comptes?compte=14"]').exists()).toBe(true);
        expect(texte).toContain('Accordée');
        expect(bouton('Accorder le prêt')).toBeUndefined();
        expect(appelsA('GET /demandes-pret/4')).toHaveLength(2);
    });

    it('non éligible : Accorder est désactivé et la raison est dite', async () => {
        await ouvrir(ENGAGEMENTS, { 'GET /demandes-pret/4/eligibilite': { donnees: NON_ELIGIBLE } }, '/demandes-pret?demande=4');
        expect(bouton('Accorder le prêt').attributes('disabled')).toBeDefined();
        expect(bouton('Refuser la demande').attributes('disabled')).toBeUndefined();
        const texte = simple(ecran.text());
        for (const attendu of ['Non éligible', '34,67 %', '88 849 FCFA', 'dépasse la limite autorisée de 33 %', 'Vous ne pouvez pas accorder ce prêt : la demande n’est pas éligible.']) {
            expect(texte).toContain(attendu);
        }
    });

    it('client sans compte actif : aucun compte proposé, la confirmation reste désactivée', async () => {
        await ouvrir(ENGAGEMENTS, { 'GET /comptes': { donnees: [], entetes: { 'x-total-count': '0' } } }, '/demandes-pret?demande=4');
        await cliquer('Accorder le prêt');
        expect(simple(ecran.text())).toContain('Ce client n’a aucun compte actif : demandez aux Finances de lui en ouvrir un.');
        expect(bouton('Confirmer l’octroi').attributes('disabled')).toBeDefined();
        await envoyer('#formulaire-octroi');
        expect(appelsA('POST /demandes-pret/4/octroyer')).toHaveLength(0);
    });

    it('refuse avec un motif obligatoire', async () => {
        await ouvrir(ENGAGEMENTS, { 'POST /demandes-pret/4/refuser': { donnees: { ...EN_ATTENTE, statut: 'REFUSEE', motifDecision: 'Revenus insuffisants', dateDecision: '2026-12-03' } } }, '/demandes-pret?demande=4');
        await cliquer('Refuser la demande');
        await envoyer('#formulaire-refus');
        expect(appelsA('POST /demandes-pret/4/refuser')).toHaveLength(0);
        expect(simple(ecran.text())).toContain('Indiquez le motif du refus : le client le lira.');

        await ecran.find('#motif-refus').setValue('  Revenus insuffisants  ');
        await envoyer('#formulaire-refus');
        expect(appelsA('POST /demandes-pret/4/refuser')[0].corps).toEqual({ motif: 'Revenus insuffisants' });
        const texte = simple(ecran.text());
        expect(texte).toContain('Demande refusée. Le client lira votre motif.');
        expect(texte).toContain('Refusée');
        expect(texte).toContain('Revenus insuffisants');
        expect(bouton('Refuser la demande')).toBeUndefined();
    });

    it('demande déjà décidée ailleurs : le refus du serveur s’affiche et la fiche se relit', async () => {
        let lectures = 0;
        await ouvrir(
            ENGAGEMENTS,
            {
                'GET /demandes-pret/4': () => ({ donnees: ++lectures === 1 ? EN_ATTENTE : ACCORDEE }),
                'POST /demandes-pret/4/refuser': { statut: 400, donnees: { erreur: 'La demande n°4 est accordée : seule une demande en attente peut être refusée.' } }
            },
            '/demandes-pret?demande=4'
        );
        await cliquer('Refuser la demande');
        await ecran.find('#motif-refus').setValue('Dossier incomplet');
        await envoyer('#formulaire-refus');
        expect(lectures).toBe(2);
        const texte = simple(ecran.text());
        expect(texte).toContain('La demande n°4 est accordée : seule une demande en attente peut être refusée.');
        expect(texte).toContain('Accordée');
        expect(bouton('Refuser la demande')).toBeUndefined();
        expect(ecran.find('#formulaire-refus').exists()).toBe(false);
    });

    it('Finances et administrateur : lecture seule', async () => {
        for (const droits of [FINANCES, ADMIN]) {
            await ouvrir(droits, {}, '/demandes-pret?demande=4');
            expect(bouton('Accorder le prêt')).toBeUndefined();
            expect(bouton('Refuser la demande')).toBeUndefined();
            expect(simple(ecran.text())).toContain('34 510 FCFA');
            fermer();
        }
        page = null;
    });

    it('n’a aucun bouton pour supprimer', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/demandes-pret?demande=4');
        expect(ecran.html().toLowerCase()).not.toMatch(/supprim|pi-trash/);
    });
});
