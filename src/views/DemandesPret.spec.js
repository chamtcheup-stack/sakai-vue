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
const SECRETARIAT = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'GERER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DOCUMENTS', 'CONSULTER_DEMANDES', 'SAISIR_DEMANDES', 'CONSULTER_PRODUITS'];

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
let routeur;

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
    routeur = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/demandes-pret', name: 'demandes', component: DemandesPret },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/comptes', name: 'comptes', component: vide },
            { path: '/prets', name: 'prets', component: vide }
        ]
    });
    await routeur.push(adresse);
    page = mount(DemandesPret, { global: { plugins: [PrimeVue, ToastService, routeur], directives: { tooltip: Tooltip } }, attachTo: document.body });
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

async function saisirNombre(id, valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((s) => s.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

const choixClient = (id) => page.findAllComponents({ name: 'ChoixClient' }).find((c) => c.props('inputId') === id);

async function choisirClient(id, client) {
    choixClient(id).vm.$emit('update:modelValue', client);
    await flushPromises();
}

// ----- Une demande saisie par le Secrétariat -----
const SAISIE = { ...EN_ATTENTE, idDemande: 61, dateDemande: '2026-12-09', montantSouhaite: 300000, dureeSouhaiteeMois: 12, motif: 'Achat d’un taxi' };
const POUR_SAISIR = {
    'GET /produits-pret': { donnees: [PRODUIT] },
    'POST /demandes-pret': { statut: 201, donnees: SAISIE },
    'GET /demandes-pret/61': { donnees: SAISIE },
    'GET /demandes-pret/61/eligibilite': { donnees: ELIGIBLE }
};
const HORS_LIMITES = 'En dehors des limites de ce produit : les Engagements en tiendront compte.';
const MOTIF_ANNULATION = 'À la demande du client, par téléphone';
const ANNULEE = { ...SAISIE, statut: 'ANNULEE', motifDecision: MOTIF_ANNULATION, dateDecision: '2026-12-09' };
const texteSaisie = () => simple(ecran.find('#formulaire-nouvelle-demande').text());

/** Produit, montant et durée valables ; le client vient de l'adresse. */
async function remplirSaisie(montantSouhaite = 300000, duree = 12) {
    await choisir('produit-nouvelle-demande', 1);
    await saisirNombre('montant-nouvelle-demande', montantSouhaite);
    await saisirNombre('duree-nouvelle-demande', duree);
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

    it('pièces exigées : chacune avec son état ; une pièce non validée empêche d’accorder', async () => {
        const avecPieces = {
            ...NON_ELIGIBLE,
            motif: 'Pièces exigées non validées : Bulletin de salaire (manquante).',
            pieces: [
                { typePiece: 'Pièce d’identité', etat: 'VALIDEE', idDocument: 70, dateExpiration: '2031-05-12' },
                { typePiece: 'Bulletin de salaire', etat: 'MANQUANTE', idDocument: null, dateExpiration: null }
            ]
        };
        await ouvrir(ENGAGEMENTS, { 'GET /demandes-pret/4/eligibilite': { donnees: avecPieces } }, '/demandes-pret?demande=4');
        const bloc = simple(ecran.find('#pieces-exigees').text());
        for (const attendu of ['Pièces exigées', 'Pièce d’identité', 'Validée', 'Bulletin de salaire', 'Manquante']) {
            expect(bloc).toContain(attendu);
        }
        // Un intertitre de la carte, à sa classe propre : Sakai donne 1,5 rem à un h4, et sa règle l'emporte sur les classes
        // de Tailwind (sce.css ne ramène que h1 à h3). Taille mesurée dans Edge par le parcours du 2026-12-18.
        expect(ecran.find('#pieces-exigees h4').classes()).toContain('titre-pieces');
        expect(bouton('Accorder le prêt').attributes('disabled')).toBeDefined();
        expect(simple(ecran.text())).toContain('Pièces exigées non validées : Bulletin de salaire (manquante).');
    });

    it('aucune pièce exigée : pas de liste de pièces', async () => {
        await ouvrir(ENGAGEMENTS, { 'GET /demandes-pret/4/eligibilite': { donnees: { ...ELIGIBLE, pieces: [] } } }, '/demandes-pret?demande=4');
        expect(ecran.find('#pieces-exigees').exists()).toBe(false);
        expect(bouton('Accorder le prêt').attributes('disabled')).toBeUndefined();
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

    it('Secrétariat : nouvelle demande pour le client de l’adresse', async () => {
        await ouvrir(SECRETARIAT, POUR_SAISIR, '/demandes-pret?client=5');
        expect(simple(page.text())).toContain('Les demandes des clients : saisie et annulation. La décision revient aux Engagements.');
        const lecturesAvant = appelsListe().length;
        const chiffresAvant = appelsChiffres().length;

        await cliquer('Nouvelle demande');
        expect(appelsA('GET /produits-pret')).toHaveLength(1);
        expect(choixClient('client-nouvelle-demande').props('modelValue')).toMatchObject({ idClient: 5, nomComplet: 'Mballa Jeanne' });
        await remplirSaisie();
        await ecran.find('#objet-nouvelle-demande').setValue('  Achat d’un taxi  ');
        await envoyer('#formulaire-nouvelle-demande');

        expect(appelsA('POST /demandes-pret')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret')[0].corps).toEqual({ client: { idClient: 5 }, produitPret: { idProduit: 1 }, montantSouhaite: 300000, dureeSouhaiteeMois: 12, motif: 'Achat d’un taxi' });
        expect(ecran.find('#formulaire-nouvelle-demande').exists()).toBe(false);
        expect(routeur.currentRoute.value.query).toEqual({ client: '5', demande: '61' });
        expect(appelsListe().length).toBeGreaterThan(lecturesAvant);
        expect(appelsChiffres().length).toBeGreaterThan(chiffresAvant);
        expect(appelsA('GET /demandes-pret/61').length).toBeGreaterThan(0);
        // Qui saisit ne décide pas
        expect(bouton('Accorder le prêt')).toBeUndefined();
        expect(bouton('Refuser la demande')).toBeUndefined();
    });

    it('objet vide : absent du corps', async () => {
        await ouvrir(SECRETARIAT, POUR_SAISIR, '/demandes-pret?client=5');
        await cliquer('Nouvelle demande');
        await remplirSaisie();
        // 255 caractères au plus : la taille de la colonne (le serveur ne la contrôle pas au dépôt)
        expect(ecran.find('#objet-nouvelle-demande').attributes('maxlength')).toBe('255');
        await ecran.find('#objet-nouvelle-demande').setValue('   ');
        await envoyer('#formulaire-nouvelle-demande');
        expect(appelsA('POST /demandes-pret')[0].corps).toEqual({ client: { idClient: 5 }, produitPret: { idProduit: 1 }, montantSouhaite: 300000, dureeSouhaiteeMois: 12 });
    });

    it('champs obligatoires et bornes, sans rien envoyer', async () => {
        await ouvrir(SECRETARIAT, POUR_SAISIR);
        await cliquer('Nouvelle demande');
        expect(choixClient('client-nouvelle-demande').props('modelValue')).toBeNull();
        await envoyer('#formulaire-nouvelle-demande');
        for (const attendu of ['Choisissez le client.', 'Choisissez le produit de prêt.', 'Le montant doit être plus grand que zéro.', 'Entre 1 et 360 mois, en nombre entier.']) {
            expect(texteSaisie()).toContain(attendu);
        }

        await choisirClient('client-nouvelle-demande', JEANNE);
        for (const duree of [0, 361, 12.5]) {
            await remplirSaisie(0, duree);
            await envoyer('#formulaire-nouvelle-demande');
            expect(simple(ecran.find('#montant-nouvelle-demande-erreur').text())).toBe('Le montant doit être plus grand que zéro.');
            expect(simple(ecran.find('#duree-nouvelle-demande-erreur').text())).toBe('Entre 1 et 360 mois, en nombre entier.');
        }
        expect(appelsA('POST /demandes-pret')).toHaveLength(0);

        // 360 mois : la borne est permise
        await remplirSaisie(300000, 360);
        await envoyer('#formulaire-nouvelle-demande');
        expect(appelsA('POST /demandes-pret')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret')[0].corps).toMatchObject({ client: { idClient: 5 }, dureeSouhaiteeMois: 360 });
    });

    it('limites du produit en aide, remarque hors limites sans blocage', async () => {
        await ouvrir(SECRETARIAT, POUR_SAISIR, '/demandes-pret?client=5');
        await cliquer('Nouvelle demande');
        await remplirSaisie();
        expect(texteSaisie()).toContain('100 000 FCFA à 2 000 000 FCFA');
        expect(texteSaisie()).toContain('6 à 36 mois');
        expect(texteSaisie()).not.toContain(HORS_LIMITES);

        await saisirNombre('duree-nouvelle-demande', 48);
        expect(texteSaisie()).toContain(HORS_LIMITES);
        await saisirNombre('duree-nouvelle-demande', 12);
        expect(texteSaisie()).not.toContain(HORS_LIMITES);
        await saisirNombre('montant-nouvelle-demande', 50000);
        expect(texteSaisie()).toContain(HORS_LIMITES);

        await envoyer('#formulaire-nouvelle-demande');
        expect(appelsA('POST /demandes-pret')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret')[0].corps).toMatchObject({ montantSouhaite: 50000, dureeSouhaiteeMois: 12 });
    });

    it('erreurs du serveur sous leur champ', async () => {
        const refus = 'Email invalide (le client doit avoir une adresse e-mail valide)';
        await ouvrir(SECRETARIAT, { ...POUR_SAISIR, 'POST /demandes-pret': { statut: 400, donnees: { erreur: refus, champs: { client: refus } } } }, '/demandes-pret?client=5');
        await cliquer('Nouvelle demande');
        await remplirSaisie();
        await envoyer('#formulaire-nouvelle-demande');
        expect(simple(ecran.find('#client-nouvelle-demande-erreur').text())).toBe(refus);
        expect(ecran.find('#formulaire-nouvelle-demande').exists()).toBe(true);
        expect(routeur.currentRoute.value.query).toEqual({ client: '5' });
    });

    it('Secrétariat : annule une demande en attente avec un motif', async () => {
        let lectures = 0;
        await ouvrir(
            SECRETARIAT,
            { 'GET /demandes-pret/61': () => ({ donnees: ++lectures === 1 ? SAISIE : ANNULEE }), 'GET /demandes-pret/61/eligibilite': { donnees: ELIGIBLE }, 'POST /demandes-pret/61/annuler': { donnees: ANNULEE } },
            '/demandes-pret?demande=61'
        );
        const lecturesListe = appelsListe().length;

        await cliquer('Annuler la demande');
        const fenetre = simple(ecran.find('#formulaire-annulation').text());
        expect(fenetre).toContain('Demande n° 61 de Mballa Jeanne : 300 000 FCFA sur 12 mois.');
        expect(fenetre).toContain('L’annulation est définitive.');
        expect(ecran.find('#motif-annulation').attributes('maxlength')).toBe('255');
        await ecran.find('#motif-annulation').setValue(`  ${MOTIF_ANNULATION}  `);
        await envoyer('#formulaire-annulation');

        expect(appelsA('POST /demandes-pret/61/annuler')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret/61/annuler')[0].corps).toEqual({ motif: MOTIF_ANNULATION });
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
        expect(lectures).toBe(2);
        const fiche = simple(page.find('#fiche-demande').text());
        expect(fiche).toContain('Annulée');
        expect(fiche).toContain(MOTIF_ANNULATION);
        expect(bouton('Annuler la demande')).toBeUndefined();
        expect(appelsListe().length).toBeGreaterThan(lecturesListe);
    });

    it('motif obligatoire, sans rien envoyer', async () => {
        await ouvrir(SECRETARIAT, { 'GET /demandes-pret/61': { donnees: SAISIE }, 'GET /demandes-pret/61/eligibilite': { donnees: ELIGIBLE } }, '/demandes-pret?demande=61');
        await cliquer('Annuler la demande');
        for (const motif of ['', '   ']) {
            await ecran.find('#motif-annulation').setValue(motif);
            await envoyer('#formulaire-annulation');
            expect(simple(ecran.find('#motif-annulation-erreur').text())).toBe('Le motif est obligatoire : il explique l’annulation.');
        }
        expect(appelsA('POST /demandes-pret/61/annuler')).toHaveLength(0);
        expect(ecran.find('#formulaire-annulation').exists()).toBe(true);
    });

    it('demande décidée entre-temps : le refus dans la fenêtre, la fiche relue', async () => {
        const refus = 'La demande n°61 est accordée : seule une demande en attente peut être annulée.';
        let lectures = 0;
        await ouvrir(
            SECRETARIAT,
            {
                'GET /demandes-pret/61': () => ({ donnees: ++lectures === 1 ? SAISIE : { ...SAISIE, statut: 'VALIDE', idPret: 9, dateDecision: '2026-12-09' } }),
                'GET /demandes-pret/61/eligibilite': { donnees: ELIGIBLE },
                'POST /demandes-pret/61/annuler': { statut: 400, donnees: { erreur: refus } }
            },
            '/demandes-pret?demande=61'
        );
        await cliquer('Annuler la demande');
        await ecran.find('#motif-annulation').setValue('Le client a changé d’avis');
        await envoyer('#formulaire-annulation');

        expect(lectures).toBe(2);
        expect(simple(ecran.find('#formulaire-annulation').text())).toContain(refus);
        expect(simple(page.find('#fiche-demande').text())).toContain('Accordée');
        expect(bouton('Annuler la demande')).toBeUndefined();
        // La demande n'est plus en attente : la confirmation ne se relance pas
        expect(bouton('Confirmer l’annulation').attributes('disabled')).toBeDefined();
        await cliquer('Fermer');
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
    });

    it('pas d’Annuler sur une demande décidée, ni pour les Engagements', async () => {
        await ouvrir(SECRETARIAT, { 'GET /demandes-pret/4': { donnees: ACCORDEE } }, '/demandes-pret?demande=4');
        expect(simple(page.find('#fiche-demande').text())).toContain('Accordée');
        expect(bouton('Annuler la demande')).toBeUndefined();
        fermer();

        for (const droits of [ENGAGEMENTS, FINANCES, ADMIN]) {
            await ouvrir(droits, {}, '/demandes-pret?demande=4');
            expect(simple(page.find('#fiche-demande').text())).toContain('En attente');
            expect(bouton('Annuler la demande')).toBeUndefined();
            fermer();
        }
        page = null;
    });

    it('Secrétariat : l’éligibilité se lit, ni Accorder ni Refuser', async () => {
        await ouvrir(SECRETARIAT, {}, '/demandes-pret?demande=4');
        expect(appelsA('GET /demandes-pret/4/eligibilite')).toHaveLength(1);
        const fiche = simple(page.find('#fiche-demande').text());
        expect(fiche).toContain('Éligible');
        expect(fiche).toContain('34 510 FCFA');
        expect(bouton('Accorder le prêt')).toBeUndefined();
        expect(bouton('Refuser la demande')).toBeUndefined();
        expect(bouton('Annuler la demande')).toBeTruthy();
    });

    it('Engagements, Finances et administrateur : pas de Nouvelle demande', async () => {
        for (const droits of [ENGAGEMENTS, FINANCES, ADMIN]) {
            await ouvrir(droits);
            expect(bouton('Nouvelle demande')).toBeUndefined();
            expect(simple(page.text())).not.toContain('La décision revient aux Engagements');
            fermer();
        }
        page = null;
    });
});
