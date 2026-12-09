import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Prets from './Prets.vue';

const FINANCES = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'ENCAISSER_ECHEANCES', 'CONSULTER_PRODUITS'];
const ENGAGEMENTS = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'DECIDER_DEMANDES', 'CONSULTER_PRETS', 'GERER_PRETS', 'CONSULTER_PRODUITS', 'GERER_PRODUITS'];
const ADMIN = ['CONSULTER_MIGRATION', 'CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_PRODUITS'];

const PRET = {
    idPret: 9,
    numeroPret: 'PRT-2026-000009',
    montantAccorde: 200000,
    tauxApplique: 12,
    dureeMois: 6,
    dateOctroi: '2026-09-15',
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
const REMBOURSE = { ...PRET, idPret: 7, numeroPret: 'PRT-2026-000007', montantAccorde: 1000000, dureeMois: 12, dateOctroi: '2026-06-01', statut: 'REMBOURSE', idClient: 6, nomClient: 'Kribi Bois SARL' };
const NOUVEAU = { ...PRET, idPret: 10, numeroPret: 'PRT-2026-000010', montantAccorde: 1500000, dureeMois: 24, dateOctroi: '2026-12-03', idCompteDeblocage: 12, numeroCompteDeblocage: 'CM0000000012' };

const echeance = (n, dateEcheance, statutPaiement, autres = {}) => ({
    idEcheance: 100 + n,
    numeroEcheance: n,
    dateEcheance,
    montantDu: 34510,
    montantPaye: statutPaiement === 'PAYEE' ? 34510 : null,
    statutPaiement,
    datePaiement: statutPaiement === 'PAYEE' ? dateEcheance : null,
    idPret: 9,
    numeroPret: 'PRT-2026-000009',
    idClient: 5,
    nomClient: 'Mballa Jeanne',
    ...autres
});
// Le 3 décembre 2026 : la n°2 (15 novembre) est passée sans paiement, son statut enregistré dit encore « à venir »
const ECHEANCIER = [
    echeance(1, '2026-10-15', 'PAYEE'),
    echeance(2, '2026-11-15', 'A_VENIR'),
    echeance(3, '2026-12-15', 'A_VENIR'),
    echeance(4, '2027-01-15', 'A_VENIR'),
    echeance(5, '2027-02-15', 'A_VENIR'),
    echeance(6, '2027-03-15', 'A_VENIR', { montantDu: 34508 })
];
const DEUXIEME_PAYEE = { ...ECHEANCIER[1], statutPaiement: 'PAYEE', montantPaye: 34510, datePaiement: '2026-12-03' };
const GARANTIES = [{ idGarantie: 1, typeGarantie: 'Hypothèque', description: 'Terrain titré à Kotto', valeurEstimee: 5000000, dateEvaluation: '2026-09-10' }];
const COMPTE_12 = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 80000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };
const COMPTE_14 = { idCompte: 14, numeroCompte: 'CM0000000014', typeCompte: 'Épargne', solde: 150000, devise: 'XAF', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };
const PRODUITS = [
    { idProduit: 1, nomProduit: 'Crédit conso', typeProduit: 'Consommation', tauxInteret: 12, dureeMinMois: 6, dureeMaxMois: 36, montantMin: 100000, montantMax: 2000000 },
    { idProduit: 2, nomProduit: 'Crédit immobilier', typeProduit: 'Immobilier', tauxInteret: 9.5, dureeMinMois: 60, dureeMaxMois: 240, montantMin: 5000000, montantMax: 50000000 }
];
const JEANNE = { idClient: 5, nomComplet: 'Mballa Jeanne' };
// L'historique des relances de PRT-9, la plus récente d'abord (ordre du serveur)
const RELANCES_9 = [
    {
        idRelance: 35,
        idPret: 9,
        numeroPret: 'PRT-2026-000009',
        idClient: 5,
        nomClient: 'Mballa Jeanne',
        idEcheance: 102,
        numeroEcheance: 2,
        dateRelance: '2026-12-01T09:00:00',
        canal: 'SMS',
        resultat: 'PROMESSE',
        datePromesse: '2026-12-10',
        montantPromis: 34510,
        etatPromesse: 'A_VENIR',
        commentaire: 'Paiera à la paie',
        idAgent: 3,
        nomAgent: 'Fotso Serge'
    },
    {
        idRelance: 31,
        idPret: 9,
        numeroPret: 'PRT-2026-000009',
        idClient: 5,
        nomClient: 'Mballa Jeanne',
        idEcheance: 102,
        numeroEcheance: 2,
        dateRelance: '2026-11-20T10:15:00',
        canal: 'APPEL',
        resultat: 'INJOIGNABLE',
        datePromesse: null,
        montantPromis: null,
        etatPromesse: null,
        commentaire: null,
        idAgent: 3,
        nomAgent: 'Fotso Serge'
    }
];

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}, adresse = '/prets') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_FINANCES', droits, 4) },
        'GET /prets': { donnees: [PRET, REMBOURSE], entetes: { 'x-total-count': '2' } },
        'GET /prets/9': { donnees: PRET },
        'GET /echeances/pret/9': { donnees: ECHEANCIER },
        'GET /garanties/pret/9': { donnees: GARANTIES },
        'GET /prets/9/relances': { donnees: [] },
        'GET /comptes': { donnees: [COMPTE_12, COMPTE_14], entetes: { 'x-total-count': '2' } },
        'GET /comptes/14': { donnees: COMPTE_14 },
        'GET /clients/5': { donnees: JEANNE },
        'GET /produits-pret': { donnees: PRODUITS },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/prets', name: 'prets', component: Prets },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/comptes', name: 'comptes', component: vide },
            { path: '/demandes-pret', name: 'demandes', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Prets, { global: { plugins: [PrimeVue, ToastService, router], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

function fermer() {
    page.unmount();
    page = null;
    deconnecter();
    document.body.innerHTML = '';
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const boutons = (texte) => ecran.findAll('button').filter((b) => b.text() === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const ligne = (n) => ecran.findAll('#echeancier tbody tr').find((tr) => tr.find('td').text() === String(n));
const tuile = (libelle) => ecran.findAll('.tuile').find((t) => t.find('.tuile-libelle').text() === libelle);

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

async function choisirDate(id, valeur) {
    composant('DatePicker', id).vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

const composant = (nom, id) => page.findAllComponents({ name: nom }).find((c) => c.props('inputId') === id);

// ----- Garanties : la fenêtre d'ajout et de modification -----
const TYPES = ['Hypothèque', 'Caution personnelle', 'Nantissement de compte', 'Gage de véhicule', 'Assurance décès-invalidité'];
const AVAL = { idGarantie: 3, typeGarantie: 'Aval bancaire', description: null, valeurEstimee: 1000000, dateEvaluation: '2026-09-12' };
const texteGarantie = () => simple(ecran.find('#formulaire-garantie').text());

/** Type, description, valeur et date valables. */
async function remplirGarantie(type = 'Gage de véhicule', description = 'Toyota Corolla LT 123 AB', valeur = 3500000, jour = new Date(2026, 11, 3)) {
    await ecran.find('#type-garantie').setValue(type);
    await ecran.find('#description-garantie').setValue(description);
    await saisirNombre('valeur-garantie', valeur);
    await choisirDate('date-garantie', jour);
}

async function choisirClient(id, client) {
    page.findAllComponents({ name: 'ChoixClient' })
        .find((c) => c.props('inputId') === id)
        .vm.$emit('update:modelValue', client);
    await flushPromises();
}

describe('page Prêts et échéances', () => {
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

    it('liste les prêts et ouvre la fiche : chiffres, échéancier et garanties', async () => {
        await ouvrir(FINANCES);
        expect(appelsA('GET /prets')[0].params).toMatchObject({ page: 0, taille: 20, tri: 'dateOctroi,desc' });
        const liste = simple(page.text());
        for (const attendu of ['2 prêts', 'PRT-2026-000009', 'Mballa Jeanne', '200 000 FCFA', 'En cours', 'PRT-2026-000007', 'Remboursé']) {
            expect(liste).toContain(attendu);
        }
        await choisir('statut-prets', 'ACTIF');
        expect(appelsA('GET /prets').at(-1).params).toMatchObject({ page: 0, statut: 'ACTIF', tri: 'dateOctroi,desc' });

        await page.find('a[href="/prets?pret=9"]').trigger('click');
        await flushPromises();
        expect(appelsA('GET /prets/9')).toHaveLength(1);
        expect(appelsA('GET /echeances/pret/9')).toHaveLength(1);
        expect(appelsA('GET /garanties/pret/9')).toHaveLength(1);
        expect(simple(tuile('Mensualité').text())).toContain('34 510 FCFA');
        expect(simple(tuile('Payé').text())).toContain('34 510 FCFA');
        expect(simple(tuile('Reste dû').text())).toContain('172 548 FCFA');
        expect(simple(tuile('Prochaine échéance').text())).toContain('15/11/2026');
        const fiche = simple(ecran.text());
        for (const attendu of ['Prêt PRT-2026-000009', 'Fotso Serge', 'CM0000000014', '12 %', '6 mois', 'Hypothèque', 'Terrain titré à Kotto', '5 000 000 FCFA']) {
            expect(fiche).toContain(attendu);
        }
        expect(page.find('a[href="/clients?client=5"]').exists()).toBe(true);
        expect(page.find('a[href="/comptes?compte=14"]').exists()).toBe(true);
        expect(page.find('#liste-prets').isVisible()).toBe(false);
    });

    it('une échéance à venir dont la date est passée s’affiche en retard', async () => {
        await ouvrir(FINANCES, {}, '/prets?pret=9');
        expect(simple(ligne(1).text())).toContain('Payée');
        expect(simple(ligne(2).text())).toContain('En retard');
        expect(simple(ligne(3).text())).toContain('À venir');
        expect(simple(tuile('Prochaine échéance').text())).toContain('En retard de 18 jours');
    });

    it('Finances : encaisse l’échéance due : compte, vérification, reçu', async () => {
        let payee = false;
        window.print = vi.fn();
        await ouvrir(
            FINANCES,
            {
                'GET /echeances/pret/9': () => ({ donnees: payee ? ECHEANCIER.map((e) => (e.numeroEcheance === 2 ? DEUXIEME_PAYEE : e)) : ECHEANCIER }),
                'POST /echeances/102/payer': () => {
                    payee = true;
                    return { donnees: DEUXIEME_PAYEE };
                },
                'GET /comptes/14': () => ({ donnees: { ...COMPTE_14, solde: payee ? 115490 : 150000 } })
            },
            '/prets?pret=9'
        );
        // Un seul bouton : sur la plus ancienne échéance non payée
        expect(boutons('Encaisser')).toHaveLength(1);
        expect(ligne(2).find('button').text()).toBe('Encaisser');
        await boutons('Encaisser')[0].trigger('click');
        await flushPromises();
        expect(appelsA('GET /comptes')[0].params).toMatchObject({ idClient: 5, statut: 'ACTIF' });
        const saisie = simple(ecran.find('#formulaire-encaissement').text());
        expect(saisie).toContain('Échéance n° 2 du 15/11/2026');
        expect(saisie).toContain('34 510 FCFA');
        // Le compte de déblocage est choisi d'office
        expect(saisie).toContain('CM0000000014 · Épargne · 150 000 FCFA');

        await envoyer('#formulaire-encaissement');
        const verification = simple(ecran.find('[aria-labelledby="verification-encaissement"]').text());
        for (const attendu of ['PRT-2026-000009', 'CM0000000014', '34 510 FCFA', '150 000 FCFA', '115 490 FCFA']) {
            expect(verification).toContain(attendu);
        }
        expect(appelsA('POST /echeances/102/payer')).toHaveLength(0);

        await cliquer('Confirmer l’encaissement');
        expect(appelsA('POST /echeances/102/payer')[0].corps).toEqual({ idCompte: 14 });
        const recu = simple(ecran.find('#recu-encaissement').text());
        for (const attendu of ['Échéance n° 2 payée', 'PRT-2026-000009', 'Mballa Jeanne', '34 510 FCFA', 'CM0000000014', '03/12/2026', '115 490 FCFA']) {
            expect(recu).toContain(attendu);
        }
        // L'échéancier se relit ; le reçu est la seule zone à imprimer
        expect(appelsA('GET /echeances/pret/9')).toHaveLength(2);
        expect(appelsA('GET /prets/9/relances')).toHaveLength(2);
        expect(simple(ligne(2).text())).toContain('Payée');
        expect(ecran.findAll('.zone-impression').map((z) => z.attributes('id'))).toEqual(['recu-encaissement']);
        await cliquer('Imprimer le reçu');
        expect(window.print).toHaveBeenCalledTimes(1);

        await cliquer('Fermer le reçu');
        expect(ecran.find('#recu-encaissement').exists()).toBe(false);
        expect(ecran.findAll('.zone-impression').map((z) => z.attributes('id'))).toEqual(['echeancier']);
        expect(ligne(3).find('button').text()).toBe('Encaisser');
    });

    it('encaissement refusé pour fonds insuffisants : le message s’affiche, l’échéancier ne change pas', async () => {
        const refus = 'Fonds insuffisants : solde de 1000.00 pour une opération de 34510.00.';
        await ouvrir(
            FINANCES,
            {
                'GET /comptes/14': { donnees: { ...COMPTE_14, solde: 1000 } },
                'POST /echeances/102/payer': { statut: 400, donnees: { erreur: refus, erreurs: [refus], champs: { montant: refus } } }
            },
            '/prets?pret=9'
        );
        await cliquer('Encaisser');
        await envoyer('#formulaire-encaissement');
        await cliquer('Confirmer l’encaissement');
        expect(simple(ecran.find('#formulaire-encaissement').text())).toContain(refus);
        expect(appelsA('GET /echeances/pret/9')).toHaveLength(1);
        expect(simple(ligne(2).text())).toContain('En retard');
        expect(ecran.find('#recu-encaissement').exists()).toBe(false);
    });

    it('encaissement refusé sur un autre compte que celui de déblocage : ce compte reste choisi', async () => {
        const refus = 'Fonds insuffisants : solde de 1000.00 pour une opération de 34510.00.';
        await ouvrir(
            FINANCES,
            {
                'GET /comptes': { donnees: [{ ...COMPTE_12, solde: 1000 }, COMPTE_14], entetes: { 'x-total-count': '2' } },
                'GET /comptes/12': { donnees: { ...COMPTE_12, solde: 1000 } },
                'POST /echeances/102/payer': { statut: 400, donnees: { erreur: refus, erreurs: [refus], champs: { montant: refus } } }
            },
            '/prets?pret=9'
        );
        await cliquer('Encaisser');
        await choisir('compte-encaissement', 12);
        await envoyer('#formulaire-encaissement');
        await cliquer('Confirmer l’encaissement');
        expect(appelsA('POST /echeances/102/payer')[0].corps).toEqual({ idCompte: 12 });
        // Le refus ramène à la saisie avec le compte refusé : le message parle de lui, pas du compte de déblocage
        const saisie = simple(ecran.find('#formulaire-encaissement').text());
        expect(saisie).toContain(refus);
        expect(saisie).toContain('CM0000000012');
        expect(saisie).not.toContain('CM0000000014');
    });

    it('Engagements : accorde un prêt sans demande ; un refus d’endettement s’affiche', async () => {
        const reponses = [
            { statut: 400, donnees: { erreur: 'Prêt refusé : le taux d’endettement calculé (41,20 %) dépasse la limite autorisée de 33 %.' } },
            { statut: 400, donnees: { erreur: 'Données invalides', champs: { compteDeblocage: 'Le compte de déblocage est obligatoire : c’est lui qui reçoit les fonds du prêt.' } } },
            { statut: 201, donnees: NOUVEAU }
        ];
        let envois = 0;
        await ouvrir(ENGAGEMENTS, {
            'POST /prets': () => reponses[envois++],
            'GET /prets/10': { donnees: NOUVEAU },
            'GET /echeances/pret/10': { donnees: [] },
            'GET /garanties/pret/10': { donnees: [] },
            'GET /prets/10/relances': { donnees: [] }
        });
        await cliquer('Accorder un prêt sans demande');
        expect(appelsA('GET /produits-pret')).toHaveLength(1);

        // Rien n'est envoyé tant que le formulaire est incomplet
        await envoyer('#formulaire-pret-sans-demande');
        expect(appelsA('POST /prets')).toHaveLength(0);
        const vide = simple(ecran.find('#formulaire-pret-sans-demande').text());
        for (const attendu of ['Choisissez le client.', 'Choisissez le produit de prêt.', 'Saisissez un montant supérieur à 0.', 'Saisissez une durée d’au moins 1 mois.']) {
            expect(vide).toContain(attendu);
        }

        await choisirClient('client-pret-sans-demande', JEANNE);
        await choisir('produit-pret-sans-demande', 1);
        await saisirNombre('montant-pret-sans-demande', 1500000);
        await saisirNombre('duree-pret-sans-demande', 24);
        const rempli = simple(ecran.find('#formulaire-pret-sans-demande').text());
        expect(rempli).toContain('100 000 FCFA à 2 000 000 FCFA');
        expect(rempli).toContain('6 à 36 mois');
        expect(appelsA('GET /comptes').at(-1).params).toMatchObject({ idClient: 5, statut: 'ACTIF' });

        await envoyer('#formulaire-pret-sans-demande');
        expect(appelsA('POST /prets')[0].corps).toEqual({ client: { idClient: 5 }, produitPret: { idProduit: 1 }, montantAccorde: 1500000, dureeMois: 24, compteDeblocage: { idCompte: 12 } });
        expect(simple(ecran.find('#formulaire-pret-sans-demande').text())).toContain('Prêt refusé : le taux d’endettement calculé (41,20 %) dépasse la limite autorisée de 33 %.');

        await envoyer('#formulaire-pret-sans-demande');
        expect(simple(ecran.find('#compte-pret-sans-demande-erreur').text())).toBe('Le compte de déblocage est obligatoire : c’est lui qui reçoit les fonds du prêt.');

        await envoyer('#formulaire-pret-sans-demande');
        expect(appelsA('POST /prets')).toHaveLength(3);
        expect(ecran.find('#formulaire-pret-sans-demande').exists()).toBe(false);
        expect(appelsA('GET /prets/10')).toHaveLength(1);
        expect(simple(ecran.text())).toContain('Prêt PRT-2026-000010');
    });

    it('Engagements n’encaisse pas ; l’administrateur lit seulement', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/prets?pret=9');
        expect(boutons('Encaisser')).toHaveLength(0);
        expect(bouton('Accorder un prêt sans demande')).toBeTruthy();
        fermer();

        await ouvrir(ADMIN, {}, '/prets?pret=9');
        expect(boutons('Encaisser')).toHaveLength(0);
        expect(bouton('Accorder un prêt sans demande')).toBeUndefined();
        expect(simple(ecran.text())).toContain('Hypothèque');
    });

    it('fiche : historique des relances, avec l’agent et l’état de chaque promesse', async () => {
        await ouvrir(FINANCES, { 'GET /prets/9/relances': { donnees: RELANCES_9 } }, '/prets?pret=9');
        expect(appelsA('GET /prets/9/relances')).toHaveLength(1);
        const historique = simple(ecran.find('#historique-relances').text());
        for (const attendu of ['01/12/2026', 'Fotso Serge', 'SMS', 'Promesse de paiement', 'Promesse à venir', '10/12/2026', '34 510 FCFA', 'Paiera à la paie', '20/11/2026', 'Appel', 'Injoignable']) {
            expect(historique).toContain(attendu);
        }
        // L'ordre du serveur est gardé : la plus récente d'abord
        expect(historique.indexOf('01/12/2026')).toBeLessThan(historique.indexOf('20/11/2026'));
    });

    it('fiche : un prêt sans relance le dit', async () => {
        await ouvrir(ADMIN, {}, '/prets?pret=9');
        expect(simple(ecran.find('#historique-relances').text())).toContain('Aucune relance pour ce prêt.');
    });

    it('Engagements : ajoute une garantie à un prêt en cours', async () => {
        // 00 h 30 le 9 décembre : à cette heure, toISOString donnerait la veille (heure de Douala)
        vi.setSystemTime(new Date(2026, 11, 9, 0, 30, 0));
        const AJOUTEE = { idGarantie: 2, typeGarantie: 'Gage de véhicule', description: 'Toyota Corolla LT 123 AB', valeurEstimee: 3500000, dateEvaluation: '2026-12-09' };
        let lectures = 0;
        await ouvrir(
            ENGAGEMENTS,
            { 'GET /garanties/pret/9': () => ({ donnees: ++lectures === 1 ? [...GARANTIES, AVAL] : [...GARANTIES, AVAL, AJOUTEE] }), 'POST /garanties': { statut: 201, donnees: { ...AJOUTEE, pret: { idPret: 9 } } } },
            '/prets?pret=9'
        );
        await cliquer('Ajouter une garantie');
        // Les types courants, puis ceux du prêt, sans doublon
        expect(ecran.findAll('#types-garantie option').map((o) => o.attributes('value'))).toEqual([...TYPES, 'Aval bancaire']);
        expect(ecran.find('#type-garantie').attributes('maxlength')).toBe('255');
        expect(ecran.find('#description-garantie').attributes('maxlength')).toBe('255');
        expect(composant('DatePicker', 'date-garantie').props('maxDate')).toEqual(new Date(2026, 11, 9));
        expect(composant('DatePicker', 'date-garantie').props('manualInput')).toBe(false);

        await remplirGarantie('  Gage de véhicule  ', '  Toyota Corolla LT 123 AB  ', 3500000, new Date(2026, 11, 9));
        await envoyer('#formulaire-garantie');

        expect(appelsA('POST /garanties')).toHaveLength(1);
        expect(appelsA('POST /garanties')[0].corps).toEqual({ typeGarantie: 'Gage de véhicule', description: 'Toyota Corolla LT 123 AB', valeurEstimee: 3500000, dateEvaluation: '2026-12-09', pret: { idPret: 9 } });
        expect(ecran.find('#formulaire-garantie').exists()).toBe(false);
        expect(lectures).toBe(2);
        expect(simple(page.find('#fiche-pret').text())).toContain('Toyota Corolla LT 123 AB');
    });

    it('modifie une garantie : champs préremplis, PUT sur son numéro', async () => {
        const MODIFIEE = { ...GARANTIES[0], description: null, valeurEstimee: 5500000, dateEvaluation: '2026-12-01' };
        let lectures = 0;
        await ouvrir(ENGAGEMENTS, { 'GET /garanties/pret/9': () => ({ donnees: ++lectures === 1 ? GARANTIES : [MODIFIEE] }), 'PUT /garanties/1': { donnees: MODIFIEE } }, '/prets?pret=9');
        await cliquer('Modifier');
        expect(ecran.find('#type-garantie').element.value).toBe('Hypothèque');
        expect(ecran.find('#description-garantie').element.value).toBe('Terrain titré à Kotto');
        expect(composant('InputNumber', 'valeur-garantie').props('modelValue')).toBe(5000000);
        expect(composant('DatePicker', 'date-garantie').props('modelValue')).toEqual(new Date(2026, 8, 10));

        await ecran.find('#description-garantie').setValue('   ');
        await saisirNombre('valeur-garantie', 5500000);
        await choisirDate('date-garantie', new Date(2026, 11, 1));
        await envoyer('#formulaire-garantie');

        expect(appelsA('POST /garanties')).toHaveLength(0);
        expect(appelsA('PUT /garanties/1')).toHaveLength(1);
        expect(appelsA('PUT /garanties/1')[0].corps).toEqual({ typeGarantie: 'Hypothèque', description: null, valeurEstimee: 5500000, dateEvaluation: '2026-12-01', pret: { idPret: 9 } });
        expect(ecran.find('#formulaire-garantie').exists()).toBe(false);
        expect(lectures).toBe(2);
        expect(simple(page.find('#fiche-pret').text())).toContain('5 500 000 FCFA');
    });

    it('champs obligatoires, sans rien envoyer', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/prets?pret=9');
        await cliquer('Ajouter une garantie');
        await envoyer('#formulaire-garantie');
        for (const attendu of ['Le type de garantie est obligatoire.', 'La valeur estimée doit être plus grande que zéro.', 'La date d’évaluation est obligatoire.']) {
            expect(texteGarantie()).toContain(attendu);
        }

        await ecran.find('#type-garantie').setValue('   ');
        await saisirNombre('valeur-garantie', 0);
        await choisirDate('date-garantie', new Date(2026, 11, 3));
        await envoyer('#formulaire-garantie');
        expect(simple(ecran.find('#type-garantie-erreur').text())).toBe('Le type de garantie est obligatoire.');
        expect(simple(ecran.find('#valeur-garantie-erreur').text())).toBe('La valeur estimée doit être plus grande que zéro.');
        expect(ecran.find('#date-garantie-erreur').exists()).toBe(false);
        expect(appelsA('POST /garanties')).toHaveLength(0);
    });

    it('erreurs du serveur sous leur champ ; celle du prêt en haut de la fenêtre, la fiche relue', async () => {
        const futur = 'La date d’évaluation ne peut pas être dans le futur.';
        const rembourse = 'Le prêt n° 9 est remboursé : ses garanties ne changent plus.';
        const reponses = [
            { statut: 400, donnees: { erreur: futur, champs: { dateEvaluation: futur } } },
            { statut: 400, donnees: { erreur: rembourse, champs: { pret: rembourse } } }
        ];
        let envois = 0;
        let lecturesPret = 0;
        await ouvrir(ENGAGEMENTS, { 'POST /garanties': () => reponses[envois++], 'GET /prets/9': () => ({ donnees: ++lecturesPret === 1 ? PRET : { ...PRET, statut: 'REMBOURSE' } }) }, '/prets?pret=9');
        await cliquer('Ajouter une garantie');
        await remplirGarantie();
        await envoyer('#formulaire-garantie');
        expect(simple(ecran.find('#date-garantie-erreur').text())).toBe(futur);
        expect(ecran.find('#formulaire-garantie').exists()).toBe(true);
        expect(lecturesPret).toBe(1);

        await choisirDate('date-garantie', new Date(2026, 11, 2));
        expect(ecran.find('#date-garantie-erreur').exists()).toBe(false);
        await envoyer('#formulaire-garantie');
        expect(texteGarantie()).toContain(rembourse);
        expect(lecturesPret).toBe(2);
        expect(simple(page.find('#fiche-pret').text())).toContain('Prêt remboursé : ses garanties ne changent plus.');
        expect(bouton('Ajouter une garantie')).toBeUndefined();
    });

    it('prêt remboursé : ni Ajouter ni Modifier, et la phrase', async () => {
        await ouvrir(ENGAGEMENTS, { 'GET /prets/7': { donnees: REMBOURSE }, 'GET /echeances/pret/7': { donnees: [] }, 'GET /garanties/pret/7': { donnees: GARANTIES }, 'GET /prets/7/relances': { donnees: [] } }, '/prets?pret=7');
        const fiche = simple(page.find('#fiche-pret').text());
        expect(fiche).toContain('Hypothèque');
        expect(fiche).toContain('Prêt remboursé : ses garanties ne changent plus.');
        expect(bouton('Ajouter une garantie')).toBeUndefined();
        expect(bouton('Modifier')).toBeUndefined();
    });

    it('Finances et administrateur : garanties en lecture seule', async () => {
        for (const droits of [FINANCES, ADMIN]) {
            await ouvrir(droits, {}, '/prets?pret=9');
            const fiche = simple(page.find('#fiche-pret').text());
            expect(fiche).toContain('Terrain titré à Kotto');
            expect(fiche).not.toContain('ses garanties ne changent plus');
            expect(bouton('Ajouter une garantie')).toBeUndefined();
            expect(bouton('Modifier')).toBeUndefined();
            fermer();
        }
        page = null;
    });

    it('n’a aucun bouton pour supprimer', async () => {
        await ouvrir(FINANCES, {}, '/prets?pret=9');
        // La fiche et son échéancier sont bien à l'écran : l'absence de bouton porte sur une page remplie
        expect(ecran.find('#echeancier').exists()).toBe(true);
        expect(ecran.html().toLowerCase()).not.toMatch(/supprim|pi-trash/);
    });
});
