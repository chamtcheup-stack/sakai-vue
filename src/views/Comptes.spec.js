import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Comptes from './Comptes.vue';

const FINANCES = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS'];
const ENGAGEMENTS = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'CONSULTER_COMPTES'];

const COURANT = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', dateOuverture: '2026-11-20', statut: 'ACTIF', idClient: 5, nomClient: 'Mballa Jeanne' };
const EPARGNE = { idCompte: 13, numeroCompte: 'CM0000000013', typeCompte: 'Épargne', solde: 0, devise: 'XAF', dateOuverture: '2026-11-21', statut: 'BLOQUE', idClient: 5, nomClient: 'Mballa Jeanne' };
const JEANNE = { idClient: 5, nom: 'Mballa', prenom: 'Jeanne', nomComplet: 'Mballa Jeanne', email: 'jeanne@exemple.test', ville: 'Douala' };

const RELEVE = {
    compte: COURANT,
    du: '2026-09-03',
    au: '2026-12-03',
    soldeDebut: 0,
    soldeFin: 150000,
    totalDebits: 50000,
    totalCredits: 200000,
    nombreOperations: 3,
    operations: [
        { idTransaction: 101, date: '2026-11-20T09:00:00', typeTransaction: 'Dépôt', libelle: 'Dépôt initial à l’ouverture du compte', sens: 'CREDIT', debit: null, credit: 200000, soldeApres: 200000, statut: 'VALIDEE' },
        { idTransaction: 102, date: '2026-11-21T10:00:00', typeTransaction: 'Retrait', libelle: 'Retrait au guichet', sens: 'DEBIT', debit: 50000, credit: null, soldeApres: 150000, statut: 'ANNULEE' },
        { idTransaction: 103, date: '2026-11-21T10:05:00', typeTransaction: 'Retrait', libelle: 'Retrait au guichet', sens: 'DEBIT', debit: 0, credit: null, soldeApres: 150000, statut: 'VALIDEE' }
    ]
};

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}, adresse = '/comptes') {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_FINANCES', droits, 4) },
        'GET /comptes': { donnees: [COURANT, EPARGNE], entetes: { 'x-total-count': '2' } },
        'GET /comptes/12': { donnees: COURANT },
        'GET /comptes/12/releve': { donnees: RELEVE },
        'GET /clients/5': { donnees: JEANNE },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/comptes', name: 'comptes', component: Comptes },
            { path: '/clients', name: 'clients', component: vide },
            { path: '/guichet', name: 'guichet', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Comptes, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);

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

describe('page Comptes et relevés', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 3, 10, 0, 0));
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
        vi.useRealTimers();
    });

    it('cherche un compte par numéro ou titulaire et filtre par statut', async () => {
        await ouvrir(FINANCES);
        const texte = simple(page.text());
        for (const attendu of ['2 comptes', 'CM0000000012', 'Mballa Jeanne', '150 000 FCFA', 'Bloqué']) {
            expect(texte).toContain(attendu);
        }
        expect(appelsA('GET /comptes')[0].params).toMatchObject({ page: 0, taille: 20 });

        await page.find('#recherche-comptes').setValue('CM00000000');
        await page.find('form[role="search"]').trigger('submit');
        await flushPromises();
        expect(appelsA('GET /comptes').at(-1).params).toMatchObject({ page: 0, recherche: 'CM00000000' });

        await choisir('statut-comptes', 'BLOQUE');
        expect(appelsA('GET /comptes').at(-1).params).toMatchObject({ page: 0, recherche: 'CM00000000', statut: 'BLOQUE' });
    });

    it('filtre les comptes d’un client donné par l’adresse', async () => {
        await ouvrir(FINANCES, {}, '/comptes?client=5');
        expect(appelsA('GET /comptes')[0].params).toMatchObject({ idClient: 5 });
        expect(page.text()).toContain('Titulaire : Mballa Jeanne');
    });

    it('fiche et relevé : soldes, totaux, lignes et période', async () => {
        await ouvrir(FINANCES, {}, '/comptes?compte=12');
        expect(appelsA('GET /comptes/12')).toHaveLength(1);
        // Par défaut : les 3 derniers mois
        expect(appelsA('GET /comptes/12/releve')[0].params).toEqual({ du: '2026-09-03', au: '2026-12-03' });
        const texte = simple(ecran.text());
        for (const attendu of ['CM0000000012', 'Mballa Jeanne', '150 000 FCFA', '200 000 FCFA', '50 000 FCFA', 'Dépôt initial à l’ouverture du compte', 'Annulée', '3 opérations']) {
            expect(texte).toContain(attendu);
        }
        expect(page.find('a[href="/clients?client=5"]').exists()).toBe(true);
        expect(page.find('a[href="/guichet?compte=12"]').exists()).toBe(true);
        expect(bouton('Imprimer')).toBeTruthy();

        await choisir('periode-releve', 'tout');
        expect(appelsA('GET /comptes/12/releve').at(-1).params ?? {}).toEqual({});
    });

    it('relevé : une date de début après la date de fin est refusée sous le champ', async () => {
        await ouvrir(
            FINANCES,
            {
                'GET /comptes/12/releve': (appel) => (appel.params?.du === '2026-12-10' ? { statut: 400, donnees: { erreur: 'Données invalides', champs: { du: 'La date de début (du) doit précéder la date de fin (au).' } } } : { donnees: RELEVE })
            },
            '/comptes?compte=12'
        );
        await choisir('periode-releve', 'autre');
        await ecran.find('#releve-du').setValue('2026-12-10');
        await ecran.find('#releve-au').setValue('2026-12-01');
        await ecran.find('#formulaire-releve').trigger('submit');
        await flushPromises();
        expect(appelsA('GET /comptes/12/releve').at(-1).params).toEqual({ du: '2026-12-10', au: '2026-12-01' });
        expect(ecran.find('#releve-du-erreur').text()).toContain('La date de début (du) doit précéder la date de fin (au).');
    });

    it('Finances : bloque après confirmation ; un refus du serveur s’affiche', async () => {
        await ouvrir(
            FINANCES,
            {
                'POST /comptes/12/bloquer': { donnees: { ...COURANT, statut: 'BLOQUE' } },
                'POST /comptes/12/fermer': { statut: 400, donnees: { erreur: 'Le compte CM0000000012 a encore un solde de 150000.00 : retirez ou virez cet argent avant de le fermer.' } }
            },
            '/comptes?compte=12'
        );
        await cliquer('Bloquer le compte');
        expect(appelsA('POST /comptes/12/bloquer')).toEqual([]); // rien avant la confirmation
        await cliquer('Confirmer le blocage');
        expect(appelsA('POST /comptes/12/bloquer')).toHaveLength(1);
        expect(bouton('Débloquer le compte')).toBeTruthy();
        expect(bouton('Bloquer le compte')).toBeUndefined();

        await cliquer('Fermer le compte');
        await cliquer('Confirmer la fermeture');
        expect(appelsA('POST /comptes/12/fermer')).toHaveLength(1);
        expect(ecran.text()).toContain('retirez ou virez cet argent avant de le fermer');
    });

    it('Finances : modifie le type ; une devise refusée s’affiche sous son champ', async () => {
        await ouvrir(
            FINANCES,
            {
                'PUT /comptes/12': (appel) =>
                    appel.corps.devise === 'EUR'
                        ? { statut: 400, donnees: { erreur: 'Données invalides', champs: { devise: 'La devise d’un compte qui a un solde (150000.00) ne peut pas changer.' } } }
                        : { donnees: { ...COURANT, typeCompte: appel.corps.typeCompte } }
            },
            '/comptes?compte=12'
        );
        await cliquer('Modifier le compte');
        page.findAllComponents({ name: 'SelectButton' })
            .find((s) => s.attributes('aria-labelledby') === 'type-modification-libelle')
            .vm.$emit('update:modelValue', 'Épargne');
        await flushPromises();
        await ecran.find('#formulaire-modification-compte').trigger('submit');
        await flushPromises();
        expect(appelsA('PUT /comptes/12')[0].corps).toEqual({ typeCompte: 'Épargne', devise: 'XAF' });
        expect(ecran.find('#formulaire-modification-compte').exists()).toBe(false);
        expect(ecran.find('#fiche-compte').text()).toContain('Épargne');

        await cliquer('Modifier le compte');
        await ecran.find('#devise-modification').setValue('eur');
        await ecran.find('#formulaire-modification-compte').trigger('submit');
        await flushPromises();
        expect(appelsA('PUT /comptes/12').at(-1).corps.devise).toBe('EUR');
        expect(ecran.find('#devise-modification-erreur').text()).toContain('ne peut pas changer');
    });

    it('lecture seule sans GERER_COMPTES', async () => {
        await ouvrir(ENGAGEMENTS, {}, '/comptes?compte=12');
        expect(bouton('Ouvrir un compte')).toBeUndefined();
        for (const action of ['Bloquer le compte', 'Débloquer le compte', 'Fermer le compte', 'Modifier le compte']) {
            expect(bouton(action), action).toBeUndefined();
        }
        expect(page.find('a[href="/guichet?compte=12"]').exists()).toBe(false); // ni opérations ni consultation au guichet
        expect(ecran.text()).toContain('Retrait au guichet'); // le relevé reste lisible
        expect(bouton('Imprimer')).toBeTruthy();
    });

    it('ouvre un compte pour un client choisi avec un dépôt initial', async () => {
        await ouvrir(FINANCES, {
            'POST /comptes': { statut: 201, donnees: { ...COURANT, idCompte: 14, numeroCompte: 'CM0000000014', solde: 50000 } },
            'GET /comptes/14': { donnees: { ...COURANT, idCompte: 14, numeroCompte: 'CM0000000014', solde: 50000 } },
            'GET /comptes/14/releve': { donnees: { ...RELEVE, operations: [], nombreOperations: 0 } }
        });
        await cliquer('Ouvrir un compte');

        // Le titulaire est obligatoire : rien n'est envoyé sans lui
        await ecran.find('#formulaire-ouverture').trigger('submit');
        await flushPromises();
        expect(ecran.text()).toContain('Choisissez le titulaire du compte.');
        expect(appelsA('POST /comptes')).toEqual([]);

        page.findComponent({ name: 'AutoComplete' }).vm.$emit('update:modelValue', JEANNE);
        page.findAllComponents({ name: 'InputNumber' })
            .find((s) => s.props('inputId') === 'depot-compte')
            .vm.$emit('update:modelValue', 50000);
        await flushPromises();
        await ecran.find('#formulaire-ouverture').trigger('submit');
        await flushPromises();
        expect(appelsA('POST /comptes')[0].corps).toEqual({ client: { idClient: 5 }, typeCompte: 'Courant', devise: 'XAF', solde: 50000 });
        expect(ecran.find('#formulaire-ouverture').exists()).toBe(false);
        expect(appelsA('GET /comptes/14')).toHaveLength(1); // la fiche du nouveau compte s'ouvre
    });

    it('n’a aucun bouton pour supprimer', async () => {
        await ouvrir(FINANCES, {}, '/comptes?compte=12');
        expect(ecran.html().toLowerCase()).not.toMatch(/supprim|pi-trash/);
    });
});
