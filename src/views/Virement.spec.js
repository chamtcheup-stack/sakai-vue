import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { dateHeure } from '@/service/format';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, estConnecte, session, terminer } from '@/service/session';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import Virement from './Virement.vue';

const COURANT = { idCompte: 12, numeroCompte: 'CM0000000012', typeCompte: 'Courant', solde: 150000, devise: 'XAF', dateOuverture: '2026-11-20', statut: 'ACTIF', idClient: 7, nomClient: 'Client Essai' };
const EPARGNE = { idCompte: 13, numeroCompte: 'CM0000000013', typeCompte: 'Épargne', solde: 40000, devise: 'XAF', dateOuverture: '2026-11-21', statut: 'ACTIF', idClient: 7, nomClient: 'Client Essai' };
const BLOQUE = { idCompte: 14, numeroCompte: 'CM0000000014', typeCompte: 'Courant', solde: 5000, devise: 'XAF', dateOuverture: '2025-03-02', statut: 'BLOQUE', idClient: 7, nomClient: 'Client Essai' };
const VIREMENT = { idTransaction: 501, date: '2026-12-10T11:00:00', montant: 25000, idCompteSource: 12, numeroCompteSource: 'CM0000000012', soldeCompteSource: 125000, numeroCompteDestination: 'CM0000000099' };
const PERDUE = 'Vérifiez vos dernières opérations avant de recommencer : le virement a pu être enregistré.';

const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(adresse = '/virement', reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /comptes': { donnees: [COURANT, EPARGNE, BLOQUE], entetes: { 'x-total-count': '3' } },
        'POST /comptes/virements': { statut: 201, donnees: VIREMENT },
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/virement', name: 'virement', component: Virement },
            { path: '/mes-comptes', name: 'mesComptes', component: vide },
            { path: '/mon-espace', name: 'espace', component: vide }
        ]
    });
    await router.push(adresse);
    page = mount(Virement, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const envois = () => appels.filter((a) => a.cle.startsWith('POST /comptes'));
const choixCompte = () => page.findAllComponents({ name: 'Select' }).find((s) => s.props('labelId') === 'compte-virement');
const bouton = (texte) => page.findAll('button').find((b) => b.text() === texte);

async function choisirCompte(id) {
    choixCompte().vm.$emit('update:modelValue', id);
    await flushPromises();
}

async function saisirMontant(valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((c) => c.props('inputId') === 'montant-virement')
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function continuer() {
    await page.find('#saisie-virement').trigger('submit');
    await flushPromises();
}

// Remplit la saisie (compte 12 choisi par l'adresse) et passe à la confirmation
async function jusquALaConfirmation(numero = ' cm 0000000099 ', somme = 25000) {
    await page.find('#numero-virement').setValue(numero);
    await saisirMontant(somme);
    await continuer();
}

async function confirmer(motDePasse = 'secret-1') {
    await page.find('#mot-de-passe-virement').setValue(motDePasse);
    await page.find('#confirmation-virement').trigger('submit');
    await flushPromises();
}

describe('virement', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
    });

    it('ne propose que les comptes actifs, celui de l’adresse d’office', async () => {
        await ouvrir('/virement?compte=13');
        expect(appelsA('GET /comptes')[0].params).toEqual({ taille: 50, tri: 'idCompte,asc' });
        const options = choixCompte().props('options');
        expect(options.map((o) => o.valeur)).toEqual([12, 13]);
        expect(simple(options[0].libelle)).toContain('150 000 FCFA');
        expect(choixCompte().props('modelValue')).toBe(13);
        page.unmount();
        deconnecter();

        // Un compte bloqué dans l'adresse n'est pas choisi
        await ouvrir('/virement?compte=14');
        expect(choixCompte().props('modelValue')).toBeNull();
        page.unmount();
        deconnecter();

        // Un seul compte actif : choisi d'office
        await ouvrir('/virement', { 'GET /comptes': { donnees: [COURANT, BLOQUE], entetes: { 'x-total-count': '2' } } });
        expect(choixCompte().props('modelValue')).toBe(12);
    });

    it('contrôles du site, sans rien envoyer', async () => {
        await ouvrir();
        await continuer();
        expect(page.text()).toContain('Le compte à débiter est obligatoire.');
        expect(page.text()).toContain('Le numéro du compte destinataire est obligatoire.');
        expect(page.text()).toContain('Le montant du virement doit être supérieur à 0.');

        await choisirCompte(12);
        await page.find('#numero-virement').setValue('cm0000000012');
        await saisirMontant(200000);
        await continuer();
        expect(page.text()).toContain('Le compte destinataire doit être différent du compte débité.');
        expect(simple(page.text())).toContain('Le montant dépasse le solde de ce compte (150 000 FCFA).');
        expect(page.find('#confirmation-virement').exists()).toBe(false);
        expect(envois()).toEqual([]);
    });

    it('« Vers un de mes comptes » remplit le numéro', async () => {
        await ouvrir('/virement?compte=12');
        const choix = page.findAll('[aria-labelledby="vers-mes-comptes"] button');
        // Ses autres comptes actifs seulement : ni le compte débité, ni le compte bloqué
        expect(choix.map((b) => b.text())).toEqual(['Épargne CM0000000013']);
        await choix[0].trigger('click');
        expect(page.find('#numero-virement').element.value).toBe('CM0000000013');
    });

    it('confirmation puis virement : corps exact, résultat, comptes relus', async () => {
        await ouvrir('/virement?compte=12');
        await jusquALaConfirmation();
        const recapitulatif = simple(page.find('#confirmation-virement').text());
        expect(recapitulatif).toContain('CM0000000012');
        expect(recapitulatif).toContain('CM0000000099');
        expect(recapitulatif).toContain('25 000 FCFA');
        expect(recapitulatif).toContain('Pour votre sécurité, votre mot de passe vous est redemandé. Après 5 essais incorrects, les virements sont bloqués 15 minutes.');
        expect(recapitulatif).toContain('Un virement confirmé ne peut pas être annulé depuis votre espace.');
        expect(envois()).toEqual([]);

        await confirmer('secret-1');
        expect(envois().map((a) => [a.cle, a.corps])).toEqual([['POST /comptes/virements', { idCompteSource: 12, numeroCompteDestination: 'CM0000000099', montant: 25000, motDePasse: 'secret-1' }]]);
        const resultat = simple(page.find('#resultat-virement').text());
        expect(resultat).toContain('Virement effectué');
        expect(resultat).toContain(`Opération n° 501 du ${simple(dateHeure('2026-12-10T11:00:00'))}`);
        expect(resultat).toContain('25 000 FCFA du compte CM0000000012 vers le compte CM0000000099');
        expect(resultat).toContain('Nouveau solde de votre compte : 125 000 FCFA');
        expect(
            page
                .findAll('a')
                .find((a) => a.text() === 'Voir le relevé de ce compte')
                .attributes('href')
        ).toBe('/mes-comptes?compte=12');
        expect(appelsA('GET /comptes')).toHaveLength(2);

        // « Faire un autre virement » : une saisie vide
        await bouton('Faire un autre virement').trigger('click');
        await flushPromises();
        expect(page.find('#numero-virement').element.value).toBe('');
        expect(
            page
                .findAllComponents({ name: 'InputNumber' })
                .find((c) => c.props('inputId') === 'montant-virement')
                .props('modelValue')
        ).toBeNull();
    });

    it('« Modifier » revient à la saisie sans rien perdre', async () => {
        await ouvrir('/virement?compte=12');
        await jusquALaConfirmation();
        await page.find('#mot-de-passe-virement').setValue('secret-1');
        await bouton('Modifier').trigger('click');
        await flushPromises();
        expect(page.find('#numero-virement').element.value).toBe(' cm 0000000099 ');
        expect(choixCompte().props('modelValue')).toBe(12);
        expect(envois()).toEqual([]);
        // Le mot de passe, lui, n'est pas gardé : il est redemandé à la confirmation suivante
        await continuer();
        expect(page.find('#mot-de-passe-virement').element.value).toBe('');
    });

    it('mot de passe vide : rien n’est envoyé', async () => {
        await ouvrir('/virement?compte=12');
        await jusquALaConfirmation();
        await confirmer('');
        expect(page.find('#mot-de-passe-virement-erreur').text()).toContain('Le mot de passe est obligatoire pour confirmer.');
        expect(envois()).toEqual([]);
    });

    it('mot de passe faux : la confirmation reste, l’erreur sous le mot de passe, champ vidé', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 400, donnees: { erreur: 'Le mot de passe est incorrect.', champs: { motDePasse: 'Le mot de passe est incorrect.' } } } });
        await jusquALaConfirmation();
        await confirmer('faux');
        expect(page.find('#confirmation-virement').exists()).toBe(true);
        expect(page.find('#mot-de-passe-virement-erreur').text()).toContain('Le mot de passe est incorrect.');
        expect(page.find('#mot-de-passe-virement').element.value).toBe('');
        expect(appelsA('GET /comptes')).toHaveLength(1);
    });

    it('numéro inconnu : retour à la saisie, l’erreur sous le numéro', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 400, donnees: { erreur: 'Aucun compte ne porte ce numéro.', champs: { numeroCompteDestination: 'Aucun compte ne porte ce numéro.' } } } });
        await jusquALaConfirmation();
        await confirmer();
        expect(page.find('#saisie-virement').exists()).toBe(true);
        expect(page.find('#numero-virement-erreur').text()).toContain('Aucun compte ne porte ce numéro.');
        expect(page.find('#numero-virement').element.value).toBe(' cm 0000000099 ');
    });

    it('trop d’essais : le message du serveur sur la confirmation', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 429, donnees: { erreur: 'Trop de tentatives : réessayez dans 15 minute(s).' } } });
        await jusquALaConfirmation();
        await confirmer();
        expect(page.find('#confirmation-virement').text()).toContain('Trop de tentatives : réessayez dans 15 minute(s).');
        expect(page.find('#mot-de-passe-virement').element.value).toBe('');
    });

    it('compte bloqué entre-temps : retour à la saisie, message, comptes relus', async () => {
        let lectures = 0;
        await ouvrir('/virement?compte=12', {
            'GET /comptes': () => {
                lectures++;
                const courant = lectures === 1 ? COURANT : { ...COURANT, statut: 'BLOQUE' };
                return { donnees: [courant, EPARGNE], entetes: { 'x-total-count': '2' } };
            },
            'POST /comptes/virements': { statut: 400, donnees: { erreur: 'Le compte CM0000000012 est BLOQUE : aucune opération n’est possible.' } }
        });
        await jusquALaConfirmation();
        await confirmer();
        expect(page.find('#saisie-virement').text()).toContain('Le compte CM0000000012 est BLOQUE : aucune opération n’est possible.');
        expect(appelsA('GET /comptes')).toHaveLength(2);
        // Le compte bloqué n'est plus proposé, ni choisi à la place du client
        expect(
            choixCompte()
                .props('options')
                .map((o) => o.valeur)
        ).toEqual([13]);
        expect(choixCompte().props('modelValue')).toBeNull();
    });

    it('compte d’un autre client : « Ce compte est introuvable. »', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 404, donnees: { erreur: "La ressource 'Compte' avec l'identifiant 12 n'a pas été trouvée." } } });
        await jusquALaConfirmation();
        await confirmer();
        expect(page.find('#saisie-virement').text()).toContain('Ce compte est introuvable.');
        expect(appelsA('GET /comptes')).toHaveLength(2);
    });

    it('réponse perdue : retour à la saisie, comptes relus, vérifier ses opérations', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 504 } });
        await jusquALaConfirmation();
        await confirmer();
        expect(page.find('#saisie-virement').text()).toContain(PERDUE);
        expect(appelsA('GET /comptes')).toHaveLength(2);
        expect(envois()).toHaveLength(1);
        expect(page.find('#numero-virement').element.value).toBe(' cm 0000000099 ');
    });

    it('session expirée à la confirmation : un seul envoi', async () => {
        await ouvrir('/virement?compte=12', { 'POST /comptes/virements': { statut: 401 } });
        await jusquALaConfirmation();
        await confirmer();
        expect(envois()).toHaveLength(1);
        expect(estConnecte.value).toBe(false);
        expect(page.find('#mot-de-passe-virement').element.value).toBe('');
        expect(appelsA('GET /comptes')).toHaveLength(1);
    });

    it('double clic : un seul virement', async () => {
        let liberer;
        const retenue = new Promise((resoudre) => (liberer = resoudre));
        await ouvrir('/virement?compte=12', {
            'POST /comptes/virements': async () => {
                await retenue;
                return { statut: 201, donnees: VIREMENT };
            }
        });
        await jusquALaConfirmation();
        await page.find('#mot-de-passe-virement').setValue('secret-1');
        page.find('#confirmation-virement').trigger('submit');
        await page.find('#confirmation-virement').trigger('submit');
        liberer();
        await flushPromises();
        expect(envois()).toHaveLength(1);
        expect(page.find('#resultat-virement').text()).toContain('Virement effectué');
    });

    it('la relecture des comptes échoue : le résultat reste', async () => {
        let lectures = 0;
        await ouvrir('/virement?compte=12', {
            'GET /comptes': () => {
                lectures++;
                return lectures === 1 ? { donnees: [COURANT, EPARGNE], entetes: { 'x-total-count': '2' } } : { statut: 500 };
            }
        });
        await jusquALaConfirmation();
        await confirmer();
        expect(appelsA('GET /comptes')).toHaveLength(2);
        expect(simple(page.find('#resultat-virement').text())).toContain('Nouveau solde de votre compte : 125 000 FCFA');
    });

    it('aucun compte actif : pas de formulaire', async () => {
        await ouvrir('/virement', { 'GET /comptes': { donnees: [BLOQUE], entetes: { 'x-total-count': '1' } } });
        expect(page.text()).toContain('Aucun de vos comptes ne peut faire de virement pour le moment.');
        expect(page.find('#saisie-virement').exists()).toBe(false);
    });
});
