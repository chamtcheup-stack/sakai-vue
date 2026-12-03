import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Recouvrement from './Recouvrement.vue';

const FINANCES = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'ENCAISSER_ECHEANCES', 'CONSULTER_PRODUITS'];
const ENGAGEMENTS = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'DECIDER_DEMANDES', 'CONSULTER_PRETS', 'GERER_PRETS', 'RELANCER_IMPAYES', 'CONSULTER_PRODUITS', 'GERER_PRODUITS'];
const ADMIN = ['CONSULTER_MIGRATION', 'CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_PRODUITS'];

const P9 = { idPret: 9, numeroPret: 'PRT-2026-000009', idClient: 5, nomClient: 'Mballa Jeanne' };
const P12 = { idPret: 12, numeroPret: 'PRT-2026-000012', idClient: 6, nomClient: 'Kribi Bois SARL' };
const P15 = { idPret: 15, numeroPret: 'PRT-2026-000015', idClient: 5, nomClient: 'Mballa Jeanne' };
const echeance = (idEcheance, pret, numeroEcheance, dateEcheance, montantDu, autres = {}) => ({
    idEcheance,
    numeroEcheance,
    dateEcheance,
    montantDu,
    montantPaye: null,
    statutPaiement: 'EN_RETARD',
    datePaiement: null,
    ...pret,
    ...autres
});
// Le 3 décembre 2026 : PRT-12 a 197 jours de retard (un acompte de 20 000 versé sur la n° 1), PRT-9 49 jours (sa n° 3
// n'est pas encore marquée par la nuit), PRT-15 8 jours. Mballa Jeanne a deux prêts en retard.
const EN_RETARD = [
    echeance(92, P9, 2, '2026-10-15', 34510),
    echeance(93, P9, 3, '2026-11-15', 34510, { statutPaiement: 'A_VENIR' }),
    echeance(121, P12, 1, '2026-05-20', 120000, { montantPaye: 20000 }),
    echeance(122, P12, 2, '2026-06-20', 120000),
    echeance(154, P15, 4, '2026-11-25', 50000)
];
const relance = (idRelance, pret, autres) => ({
    idRelance,
    ...pret,
    idEcheance: null,
    numeroEcheance: 1,
    dateRelance: '2026-12-01T09:00:00',
    canal: 'APPEL',
    resultat: 'PROMESSE',
    datePromesse: null,
    montantPromis: null,
    etatPromesse: null,
    commentaire: null,
    idAgent: 3,
    nomAgent: 'Fotso Serge',
    ...autres
});
const DERNIERES = [relance(31, P12, { dateRelance: '2026-11-20T10:15:00', datePromesse: '2026-11-30', montantPromis: 100000, etatPromesse: 'NON_TENUE' }), relance(35, P9, { canal: 'SMS', datePromesse: '2026-12-10', etatPromesse: 'A_VENIR' })];
const PRET_9 = { ...P9, montantAccorde: 200000, tauxApplique: 12, dureeMois: 6, dateOctroi: '2026-09-15', statut: 'ACTIF', idProduit: 1, nomProduit: 'Crédit conso', idCompteDeblocage: 14, numeroCompteDeblocage: 'CM0000000014' };
const N2_PAYEE = { ...EN_RETARD[0], statutPaiement: 'PAYEE', montantPaye: 34510, datePaiement: '2026-12-03' };
const COMPTE_12 = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 80000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };
const COMPTE_14 = { idCompte: 14, numeroCompte: 'CM0000000014', typeCompte: 'Épargne', solde: 150000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_FINANCES', droits, 4) },
        'GET /echeances/en-retard': { donnees: EN_RETARD },
        'GET /relances/dernieres': { donnees: DERNIERES },
        'GET /prets/9': { donnees: PRET_9 },
        'GET /comptes': { donnees: [COMPTE_12, COMPTE_14], entetes: { 'x-total-count': '2' } },
        'GET /comptes/14': { donnees: COMPTE_14 },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/recouvrement', name: 'recouvrement', component: Recouvrement },
            { path: '/prets', name: 'prets', component: vide },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/comptes', name: 'comptes', component: vide }
        ]
    });
    await router.push('/recouvrement');
    page = mount(Recouvrement, { global: { plugins: [PrimeVue, ToastService, router], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

function fermer() {
    page.unmount();
    page = null;
    deconnecter();
    document.body.innerHTML = '';
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte);
const boutons = (texte) => ecran.findAll('button').filter((b) => b.text() === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const tuile = (libelle) => ecran.findAll('.tuile').find((t) => t.find('.tuile-libelle').text() === libelle);
// Le tableau (grand écran) et les cartes (téléphone) sont tous deux dans le DOM : les lignes se lisent dans le tableau
const lignes = () => ecran.findAll('#liste-recouvrement table tbody tr').filter((tr) => !tr.classes('p-datatable-empty-message'));
const numeros = () => lignes().map((tr) => tr.find('td').text());
const ligne = (numero) => lignes().find((tr) => tr.find('td').text() === numero);
const cartes = () => ecran.findAll('#liste-recouvrement li');

async function cliquer(texte) {
    await bouton(texte).trigger('click');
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

async function choisirDate(id, valeur) {
    page.findAllComponents({ name: 'DatePicker' })
        .find((d) => d.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('page Recouvrement', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 3, 10, 0, 0));
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });
    afterEach(() => {
        page?.unmount();
        page = null;
        deconnecter();
        document.body.innerHTML = '';
        vi.useRealTimers();
    });

    it('regroupe les impayés par prêt avec tranches et chiffres', async () => {
        await ouvrir(FINANCES);
        expect(appelsA('GET /echeances/en-retard')).toHaveLength(1);
        expect(simple(page.find('h1').text())).toBe('Recouvrement');
        expect(simple(page.text())).toContain('au 03/12/2026');

        expect(simple(tuile('Montant en retard').text())).toContain('339 020 FCFA');
        expect(simple(tuile('Montant en retard').text())).toContain('5 échéances');
        expect(simple(tuile('Prêts en retard').text())).toContain('3');
        expect(simple(tuile('Prêts en retard').text())).toContain('197 jours');
        expect(simple(tuile('Clients concernés').text())).toContain('2');
        expect(simple(tuile('1 à 30 jours').text())).toContain('50 000 FCFA');
        expect(simple(tuile('1 à 30 jours').text())).toContain('1 prêt');
        expect(simple(tuile('31 à 60 jours').text())).toContain('69 020 FCFA');
        expect(simple(tuile('61 à 90 jours').text())).toContain('0 FCFA');
        expect(simple(tuile('61 à 90 jours').text())).toContain('Aucun prêt');
        expect(simple(tuile('91 à 180 jours').text())).toContain('0 FCFA');
        expect(simple(tuile('Plus de 180 jours').text())).toContain('220 000 FCFA');

        // Le plus ancien retard d'abord ; l'acompte de 20 000 est déduit
        expect(numeros()).toEqual(['PRT-2026-000012', 'PRT-2026-000009', 'PRT-2026-000015']);
        const kribi = simple(ligne('PRT-2026-000012').text());
        for (const attendu of ['Kribi Bois SARL', 'n° 1 et 2', '220 000 FCFA', '20/05/2026', '197 jours', 'Plus de 180 jours']) {
            expect(kribi).toContain(attendu);
        }
        const jeanne = simple(ligne('PRT-2026-000009').text());
        for (const attendu of ['Mballa Jeanne', 'n° 2 et 3', '69 020 FCFA', '15/10/2026', '49 jours', '31 à 60 jours']) {
            expect(jeanne).toContain(attendu);
        }
        expect(simple(ligne('PRT-2026-000015').text())).toContain('n° 4');
        expect(simple(page.text())).toContain('3 prêts en retard');

        // Une ligne ouvre son prêt et son client ; le téléphone a une carte par prêt
        expect(ligne('PRT-2026-000012').find('a[href="/prets?pret=12"]').exists()).toBe(true);
        expect(ligne('PRT-2026-000012').find('a[href="/clients?client=6"]').exists()).toBe(true);
        expect(cartes()).toHaveLength(3);
    });

    it('filtre par tranche et par client, sans nouvel appel', async () => {
        await ouvrir(FINANCES);
        await choisir('tranche-recouvrement', 'Plus de 180 jours');
        expect(numeros()).toEqual(['PRT-2026-000012']);
        expect(cartes()).toHaveLength(1);
        expect(simple(page.text())).toContain('1 prêt sur 3');

        await choisir('tranche-recouvrement', null);
        await choisir('client-recouvrement', 5);
        expect(numeros()).toEqual(['PRT-2026-000009', 'PRT-2026-000015']);
        expect(simple(page.text())).toContain('2 prêts sur 3');
        expect(simple(page.text())).toContain('119 020 FCFA');
        // Les chiffres du haut restent ceux de tous les impayés
        expect(simple(tuile('Montant en retard').text())).toContain('339 020 FCFA');

        await choisir('tranche-recouvrement', '61 à 90 jours');
        expect(numeros()).toEqual([]);
        expect(simple(page.text())).toContain('Aucun prêt en retard ne correspond à ces filtres.');
        expect(appelsA('GET /echeances/en-retard')).toHaveLength(1);
    });

    it('Finances : encaisse depuis la ligne puis la liste se recharge', async () => {
        let payee = false;
        window.print = vi.fn();
        await ouvrir(FINANCES, {
            'GET /echeances/en-retard': () => ({ donnees: payee ? EN_RETARD.filter((e) => e.idEcheance !== 92) : EN_RETARD }),
            'POST /echeances/92/payer': () => {
                payee = true;
                return { donnees: N2_PAYEE };
            },
            'GET /comptes/14': () => ({ donnees: { ...COMPTE_14, solde: payee ? 115490 : 150000 } })
        });
        // Un bouton par prêt dans le tableau
        expect(ligne('PRT-2026-000009').find('button').text()).toBe('Encaisser');
        await ligne('PRT-2026-000009').find('button').trigger('click');
        await flushPromises();
        expect(appelsA('GET /prets/9')).toHaveLength(1);
        // L'échéance proposée est la plus ancienne non payée du prêt, sur le compte de déblocage
        const saisie = simple(ecran.find('#formulaire-encaissement').text());
        expect(saisie).toContain('Échéance n° 2 du 15/10/2026');
        expect(saisie).toContain('34 510 FCFA');
        expect(saisie).toContain('CM0000000014 · Épargne · 150 000 FCFA');
        // Pendant un encaissement, les autres lignes attendent
        expect(ligne('PRT-2026-000012').find('button').attributes('disabled')).toBeDefined();

        await ecran.find('#formulaire-encaissement').trigger('submit');
        await flushPromises();
        expect(simple(ecran.find('[aria-labelledby="verification-encaissement"]').text())).toContain('115 490 FCFA');
        await cliquer('Confirmer l’encaissement');
        expect(appelsA('POST /echeances/92/payer')[0].corps).toEqual({ idCompte: 14 });
        expect(simple(ecran.find('#recu-encaissement').text())).toContain('Échéance n° 2 payée');
        expect(ecran.findAll('.zone-impression').map((z) => z.attributes('id'))).toEqual(['recu-encaissement']);

        // La liste et les chiffres se relisent : il reste la n° 3 de PRT-9
        expect(appelsA('GET /echeances/en-retard')).toHaveLength(2);
        const jeanne = simple(ligne('PRT-2026-000009').text());
        for (const attendu of ['n° 3', '34 510 FCFA', '15/11/2026', '18 jours', '1 à 30 jours']) {
            expect(jeanne).toContain(attendu);
        }
        expect(simple(tuile('Montant en retard').text())).toContain('304 510 FCFA');
        expect(ligne('PRT-2026-000012').find('button').attributes('disabled')).toBeUndefined();

        await cliquer('Fermer le reçu');
        expect(ecran.find('#recu-encaissement').exists()).toBe(false);
        expect(ecran.find('#encaissement-recouvrement').exists()).toBe(false);
    });

    it('un client filtré reste choisi après l’encaissement de son dernier impayé', async () => {
        let payee = false;
        await ouvrir(FINANCES, {
            'GET /echeances/en-retard': () => ({ donnees: EN_RETARD.filter((e) => e.idPret === 12 || (e.idPret === 15 && !payee)) }),
            'GET /prets/15': { donnees: { ...PRET_9, ...P15, montantAccorde: 300000 } },
            'POST /echeances/154/payer': () => {
                payee = true;
                return { donnees: { ...EN_RETARD[4], statutPaiement: 'PAYEE', montantPaye: 50000, datePaiement: '2026-12-03' } };
            }
        });
        await choisir('client-recouvrement', 5);
        expect(numeros()).toEqual(['PRT-2026-000015']);
        await ligne('PRT-2026-000015').find('button').trigger('click');
        await flushPromises();
        await ecran.find('#formulaire-encaissement').trigger('submit');
        await flushPromises();
        await cliquer('Confirmer l’encaissement');
        expect(appelsA('POST /echeances/154/payer')).toHaveLength(1);
        // Mballa Jeanne n'a plus d'impayé : le filtre la garde (son nom reste affiché), la liste le dit
        expect(simple(ecran.find('#client-recouvrement').text())).toBe('Mballa Jeanne (aucun prêt en retard)');
        expect(numeros()).toEqual([]);
        expect(simple(page.text())).toContain('Aucun prêt en retard ne correspond à ces filtres.');
    });

    it('Engagements et administrateur : aucun encaissement', async () => {
        await ouvrir(ENGAGEMENTS);
        expect(numeros()).toHaveLength(3);
        expect(boutons('Encaisser')).toHaveLength(0);
        fermer();

        await ouvrir(ADMIN);
        expect(numeros()).toHaveLength(3);
        expect(boutons('Encaisser')).toHaveLength(0);
        expect(ligne('PRT-2026-000012').find('a[href="/prets?pret=12"]').exists()).toBe(true);
    });

    it('dernière relance et état de sa promesse sur chaque ligne ; filtres jamais relancé, promesse non tenue, promesse à venir', async () => {
        await ouvrir(FINANCES);
        expect(appelsA('GET /relances/dernieres')).toHaveLength(1);
        const kribi = simple(ligne('PRT-2026-000012').text());
        for (const attendu of ['20/11/2026', 'Appel', 'Promesse de paiement', 'Promesse non tenue', '30/11/2026']) {
            expect(kribi).toContain(attendu);
        }
        const jeanne = simple(ligne('PRT-2026-000009').text());
        for (const attendu of ['01/12/2026', 'SMS', 'Promesse à venir', '10/12/2026']) {
            expect(jeanne).toContain(attendu);
        }
        expect(simple(ligne('PRT-2026-000015').text())).toContain('Jamais relancé');

        await choisir('relance-recouvrement', 'JAMAIS');
        expect(numeros()).toEqual(['PRT-2026-000015']);
        await choisir('relance-recouvrement', 'NON_TENUE');
        expect(numeros()).toEqual(['PRT-2026-000012']);
        await choisir('relance-recouvrement', 'A_VENIR');
        expect(numeros()).toEqual(['PRT-2026-000009']);
        expect(simple(page.text())).toContain('1 prêt sur 3');
        // Filtres locaux : aucun nouvel appel
        expect(appelsA('GET /echeances/en-retard')).toHaveLength(1);
        expect(appelsA('GET /relances/dernieres')).toHaveLength(1);
    });

    it('Engagements : relance avec promesse ; date et montant promis demandés seulement pour une promesse ; un refus du serveur s’affiche sous son champ', async () => {
        const refus = 'Une promesse se note à 90 jours au plus : au plus tard le 03/03/2027.';
        const notee = relance(40, P15, { idEcheance: 154, numeroEcheance: 4, dateRelance: '2026-12-03T10:00:00', datePromesse: '2026-12-10', montantPromis: 50000, etatPromesse: 'A_VENIR', commentaire: 'Paiera vendredi' });
        let envois = 0;
        await ouvrir(ENGAGEMENTS, {
            'POST /prets/15/relances': () => (envois++ === 0 ? { statut: 400, donnees: { erreur: refus, champs: { datePromesse: refus } } } : { statut: 201, donnees: notee }),
            'GET /relances/dernieres': () => ({ donnees: envois > 1 ? [...DERNIERES, notee] : DERNIERES })
        });
        expect(boutons('Encaisser')).toHaveLength(0);
        await ligne('PRT-2026-000015')
            .findAll('button')
            .find((b) => b.text() === 'Relancer')
            .trigger('click');
        await flushPromises();
        const formulaire = () => ecran.find('#formulaire-relance');
        const fenetre = simple(ecran.find('.p-dialog').text());
        expect(fenetre).toContain('PRT-2026-000015');
        expect(fenetre).toContain('Mballa Jeanne');

        // Rien ne part sans canal ni résultat
        await formulaire().trigger('submit');
        await flushPromises();
        expect(appelsA('POST /prets/15/relances')).toHaveLength(0);
        expect(simple(formulaire().text())).toContain('Choisissez le canal de la relance.');
        expect(simple(formulaire().text())).toContain('Choisissez le résultat de la relance.');

        // La date et le montant promis n'apparaissent que pour une promesse ; la date est alors obligatoire
        await choisir('canal-relance', 'APPEL');
        await choisir('resultat-relance', 'JOINT');
        expect(ecran.find('#date-promesse-relance').exists()).toBe(false);
        expect(ecran.find('#montant-promis-relance').exists()).toBe(false);
        await choisir('resultat-relance', 'PROMESSE');
        expect(ecran.find('#date-promesse-relance').exists()).toBe(true);
        expect(ecran.find('#montant-promis-relance').exists()).toBe(true);
        await formulaire().trigger('submit');
        await flushPromises();
        expect(appelsA('POST /prets/15/relances')).toHaveLength(0);
        expect(simple(formulaire().text())).toContain('Indiquez le jour où le client promet de payer.');

        await choisirDate('date-promesse-relance', new Date(2026, 11, 10));
        await saisirNombre('montant-promis-relance', 50000);
        await ecran.find('#commentaire-relance').setValue('Paiera vendredi');
        await formulaire().trigger('submit');
        await flushPromises();
        expect(appelsA('POST /prets/15/relances')[0].corps).toEqual({ canal: 'APPEL', resultat: 'PROMESSE', datePromesse: '2026-12-10', montantPromis: 50000, commentaire: 'Paiera vendredi' });
        // Le refus du serveur s'affiche sous son champ ; la fenêtre reste ouverte
        expect(simple(ecran.find('#date-promesse-relance-erreur').text())).toBe(refus);

        await formulaire().trigger('submit');
        await flushPromises();
        expect(appelsA('POST /prets/15/relances')).toHaveLength(2);
        expect(ecran.find('#formulaire-relance').exists()).toBe(false);
        expect(appelsA('GET /relances/dernieres')).toHaveLength(2);
        expect(simple(ligne('PRT-2026-000015').text())).toContain('Promesse à venir');
    });

    it('une relance sans promesse n’envoie ni date ni montant', async () => {
        await ouvrir(ENGAGEMENTS, { 'POST /prets/15/relances': { statut: 201, donnees: relance(41, P15, { resultat: 'INJOIGNABLE' }) } });
        await ligne('PRT-2026-000015')
            .findAll('button')
            .find((b) => b.text() === 'Relancer')
            .trigger('click');
        await flushPromises();
        await choisir('canal-relance', 'VISITE');
        await choisir('resultat-relance', 'PROMESSE');
        await choisirDate('date-promesse-relance', new Date(2026, 11, 10));
        // Le résultat change : la date saisie ne part pas
        await choisir('resultat-relance', 'INJOIGNABLE');
        await ecran.find('#formulaire-relance').trigger('submit');
        await flushPromises();
        expect(appelsA('POST /prets/15/relances')[0].corps).toEqual({ canal: 'VISITE', resultat: 'INJOIGNABLE' });
    });

    it('Finances et administrateur : pas de bouton Relancer', async () => {
        await ouvrir(FINANCES);
        expect(numeros()).toHaveLength(3);
        expect(boutons('Relancer')).toHaveLength(0);
        fermer();

        await ouvrir(ADMIN);
        expect(boutons('Relancer')).toHaveLength(0);
        expect(simple(ligne('PRT-2026-000012').text())).toContain('Promesse non tenue');
    });

    it('relances illisibles : les impayés restent, « Jamais relancé » n’est pas affirmé', async () => {
        let essais = 0;
        await ouvrir(FINANCES, {
            'GET /relances/dernieres': () => (essais++ === 0 ? { statut: 500, donnees: { erreur: 'Erreur interne du serveur' } } : { donnees: DERNIERES })
        });
        expect(numeros()).toHaveLength(3);
        expect(simple(page.text())).toContain('Les relances n’ont pas pu être lues : Erreur interne du serveur');
        expect(simple(page.text())).not.toContain('Jamais relancé');

        await cliquer('Réessayer');
        expect(appelsA('GET /echeances/en-retard')).toHaveLength(1);
        expect(simple(ligne('PRT-2026-000012').text())).toContain('Promesse non tenue');
        expect(simple(ligne('PRT-2026-000015').text())).toContain('Jamais relancé');
    });

    it('aucun impayé : la page le dit', async () => {
        await ouvrir(FINANCES, { 'GET /echeances/en-retard': { donnees: [] } });
        expect(simple(page.text())).toContain('Aucune échéance en retard : toutes les échéances échues sont payées.');
        expect(simple(tuile('Montant en retard').text())).toContain('0 FCFA');
        expect(simple(tuile('Prêts en retard').text())).toContain('0');
        expect(ecran.find('#liste-recouvrement table').exists()).toBe(false);
    });

    it('une lecture impossible s’affiche avec « Réessayer »', async () => {
        let essais = 0;
        await ouvrir(FINANCES, {
            'GET /echeances/en-retard': () => (essais++ === 0 ? { statut: 500, donnees: { erreur: 'Erreur interne du serveur' } } : { donnees: EN_RETARD })
        });
        expect(simple(page.text())).toContain('Erreur interne du serveur');
        await cliquer('Réessayer');
        expect(numeros()).toHaveLength(3);
    });
});
