import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import MesDemandes from './MesDemandes.vue';

const CONSO = { idProduit: 1, nomProduit: 'Crédit conso', typeProduit: 'Consommation', tauxInteret: 12, dureeMinMois: 6, dureeMaxMois: 36, montantMin: 100000, montantMax: 2000000 };
const PME = { idProduit: 2, nomProduit: 'Microcrédit PME', typeProduit: 'Professionnel', tauxInteret: 9.5, dureeMinMois: 12, dureeMaxMois: 48, montantMin: 500000, montantMax: 5000000 };

const EN_ATTENTE = {
    idDemande: 60,
    dateDemande: '2026-12-08',
    montantSouhaite: 800000,
    dureeSouhaiteeMois: 18,
    motif: 'Travaux de la boutique',
    statut: 'EN_ATTENTE',
    idClient: 7,
    nomClient: 'Client Essai',
    idProduit: 1,
    nomProduit: 'Crédit conso',
    idPret: null,
    motifDecision: null,
    dateDecision: null
};
const REFUSEE = { ...EN_ATTENTE, idDemande: 58, dateDemande: '2026-11-02', montantSouhaite: 3000000, dureeSouhaiteeMois: 36, statut: 'REFUSEE', motifDecision: 'Revenus insuffisants pour ce montant', dateDecision: '2026-11-05' };
const ANNULEE = { ...EN_ATTENTE, idDemande: 57, dateDemande: '2026-10-20', statut: 'ANNULEE', motifDecision: 'Annulée par le client', dateDecision: '2026-10-22' };
const ACCORDEE = { ...EN_ATTENTE, idDemande: 55, dateDemande: '2026-10-01', montantSouhaite: 500000, dureeSouhaiteeMois: 12, idProduit: 2, nomProduit: 'Microcrédit PME', motif: null, statut: 'VALIDE', idPret: 9, dateDecision: '2026-10-03' };
const DEPOSEE = { ...EN_ATTENTE, idDemande: 61, dateDemande: '2026-12-11', montantSouhaite: 1500000, dureeSouhaiteeMois: 24, idProduit: 2, nomProduit: 'Microcrédit PME', motif: 'Achat d’un taxi' };

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;
let routeur;

async function ouvrir(adresse = '/mes-demandes', reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /demandes-pret': { donnees: [EN_ATTENTE, REFUSEE, ANNULEE, ACCORDEE], entetes: { 'x-total-count': '4' } },
        'GET /produits-pret': { donnees: [PME, CONSO] },
        'GET /demandes-pret/60': { donnees: EN_ATTENTE },
        'GET /demandes-pret/58': { donnees: REFUSEE },
        'GET /demandes-pret/57': { donnees: ANNULEE },
        'GET /demandes-pret/55': { donnees: ACCORDEE },
        'POST /demandes-pret': { statut: 201, donnees: DEPOSEE },
        'GET /demandes-pret/61': { donnees: DEPOSEE },
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    routeur = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mes-demandes', name: 'mesDemandes', component: MesDemandes },
            { path: '/mes-prets', name: 'mesPrets', component: vide },
            { path: '/mon-espace', name: 'espace', component: vide }
        ]
    });
    await routeur.push(adresse);
    page = mount(MesDemandes, { global: { plugins: [PrimeVue, ToastService, routeur] }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const appelsListe = () => appelsA('GET /demandes-pret');
const lien = (href) => page.findAll('a').find((a) => a.attributes('href') === href);
const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const texteSaisie = () => simple(ecran.find('#formulaire-nouvelle-demande').text());
const fiche = () => simple(page.find('#ma-demande').text());
const select = (id) => page.findAllComponents({ name: 'Select' }).find((s) => s.props('labelId') === id);

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function envoyer() {
    await ecran.find('#formulaire-nouvelle-demande').trigger('submit');
    await flushPromises();
}

async function envoyerAnnulation() {
    await ecran.find('#formulaire-annulation').trigger('submit');
    await flushPromises();
}

async function choisir(id, valeur) {
    select(id).vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function saisirNombre(id, valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((s) => s.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('mes demandes de prêt', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('liste ses demandes, les plus récentes d’abord', async () => {
        await ouvrir();
        expect(appelsListe()).toHaveLength(1);
        // Le serveur ne rend que les demandes du client connecté : aucun numéro de client n'est envoyé
        expect(appelsListe()[0].params).toEqual({ page: 0, taille: 20, tri: 'idDemande,desc' });
        const liste = simple(page.find('#liste-mes-demandes').text());
        for (const attendu of ['Demande n° 60', 'Crédit conso', '800 000 FCFA · 18 mois', 'Déposée le 08/12/2026', 'En attente', 'Demande n° 58', 'Refusée', 'Demande n° 57', 'Annulée', 'Demande n° 55', 'Microcrédit PME', 'Accordée']) {
            expect(liste).toContain(attendu);
        }
        expect(liste).not.toContain('Client Essai');
        expect(lien('/mes-demandes?demande=58')).toBeDefined();
    });

    it('sans demande : le message', async () => {
        await ouvrir('/mes-demandes', { 'GET /demandes-pret': { donnees: [], entetes: { 'x-total-count': '0' } } });
        expect(simple(page.find('#liste-mes-demandes').text())).toContain('Vous n’avez encore déposé aucune demande.');
    });

    it('catalogue : « Demander ce prêt » choisit ce produit dans le formulaire', async () => {
        await ouvrir();
        const catalogue = simple(page.find('#nos-prets').text());
        for (const attendu of ['Crédit conso', 'Consommation', '12 %', '100 000 FCFA à 2 000 000 FCFA', '6 à 36 mois', 'Microcrédit PME', 'Professionnel', '9,5 %', '500 000 FCFA à 5 000 000 FCFA', '12 à 48 mois']) {
            expect(catalogue).toContain(attendu);
        }
        expect(catalogue.indexOf('Crédit conso')).toBeLessThan(catalogue.indexOf('Microcrédit PME'));

        await page.find('#produit-2').find('button').trigger('click');
        await flushPromises();
        expect(ecran.find('#formulaire-nouvelle-demande').exists()).toBe(true);
        expect(select('produit-nouvelle-demande').props('modelValue')).toBe(2);
        expect(texteSaisie()).toContain('500 000 FCFA à 5 000 000 FCFA, 12 à 48 mois, taux de 9,5 %.');
    });

    it('dépôt sans choix du client : corps sans client, la fiche de la demande s’ouvre', async () => {
        await ouvrir();
        const lecturesAvant = appelsListe().length;
        await cliquer('Nouvelle demande');
        expect(page.findAllComponents({ name: 'ChoixClient' })).toHaveLength(0);
        expect(texteSaisie()).toContain('Votre demande est étudiée par la banque ; la date est celle du jour.');
        expect(texteSaisie()).toContain('Facultatif : ce que vous voulez financer (255 caractères au plus).');
        expect(texteSaisie()).not.toContain('Au nom d’un client');

        await choisir('produit-nouvelle-demande', 2);
        await saisirNombre('montant-nouvelle-demande', 1500000);
        await saisirNombre('duree-nouvelle-demande', 24);
        await ecran.find('#objet-nouvelle-demande').setValue('  Achat d’un taxi  ');
        await envoyer();

        expect(appelsA('POST /demandes-pret')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret')[0].corps).toEqual({ produitPret: { idProduit: 2 }, montantSouhaite: 1500000, dureeSouhaiteeMois: 24, motif: 'Achat d’un taxi' });
        expect(ecran.find('#formulaire-nouvelle-demande').exists()).toBe(false);
        expect(routeur.currentRoute.value.query).toEqual({ demande: '61' });
        expect(appelsListe().length).toBeGreaterThan(lecturesAvant);
        expect(fiche()).toContain('Demande n° 61');
        expect(fiche()).toContain('Votre demande est enregistrée : elle attend la décision de la banque.');
        expect(page.find('#liste-mes-demandes').isVisible()).toBe(false);
    });

    it('hors des limites du produit : la remarque du client, sans blocage', async () => {
        await ouvrir();
        await cliquer('Nouvelle demande');
        await choisir('produit-nouvelle-demande', 1);
        await saisirNombre('montant-nouvelle-demande', 50000);
        await saisirNombre('duree-nouvelle-demande', 12);
        expect(texteSaisie()).toContain('En dehors des limites de ce produit : la banque pourra refuser la demande.');
        expect(texteSaisie()).not.toContain('Engagements');

        await envoyer();
        expect(appelsA('POST /demandes-pret')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret')[0].corps).toEqual({ produitPret: { idProduit: 1 }, montantSouhaite: 50000, dureeSouhaiteeMois: 12 });
    });

    it('refus du serveur sur le client : le message en haut du formulaire', async () => {
        // Le client n'a pas de champ « client » : l'erreur que le serveur range sous ce nom ne doit pas disparaître
        const refus = 'Email invalide (le client doit avoir une adresse e-mail valide)';
        await ouvrir('/mes-demandes', { 'POST /demandes-pret': { statut: 400, donnees: { erreur: refus, champs: { client: refus } } } });
        await cliquer('Nouvelle demande');
        await choisir('produit-nouvelle-demande', 1);
        await saisirNombre('montant-nouvelle-demande', 300000);
        await saisirNombre('duree-nouvelle-demande', 12);
        await envoyer();
        expect(texteSaisie()).toContain(refus);
        expect(routeur.currentRoute.value.query).toEqual({});
    });

    it('l’adresse ?nouvelle=1 ouvre le formulaire', async () => {
        await ouvrir('/mes-demandes?nouvelle=1');
        expect(ecran.find('#formulaire-nouvelle-demande').exists()).toBe(true);
        expect(select('produit-nouvelle-demande').props('modelValue')).toBeNull();
        expect(select('produit-nouvelle-demande').props('options')).toHaveLength(2);
        // L'adresse est quittée : revenir sur la page ne rouvre pas le formulaire
        expect(routeur.currentRoute.value.fullPath).toBe('/mes-demandes');
    });

    it('fiche : motif du refus, lien vers le prêt d’une demande accordée, jamais d’éligibilité', async () => {
        await ouvrir('/mes-demandes?demande=58');
        expect(page.find('#liste-mes-demandes').isVisible()).toBe(false);
        for (const attendu of ['Demande n° 58', 'Déposée le 02/11/2026', 'Crédit conso', '3 000 000 FCFA', '36 mois', 'Travaux de la boutique', 'Refusée le 05/11/2026', 'Motif du refus : Revenus insuffisants pour ce montant']) {
            expect(fiche()).toContain(attendu);
        }
        expect(lien('/mes-prets?pret=9')).toBeUndefined();

        await routeur.push('/mes-demandes?demande=57');
        await flushPromises();
        expect(fiche()).toContain('Annulée le 22/10/2026');
        expect(fiche()).toContain('Motif de l’annulation : Annulée par le client');

        await routeur.push('/mes-demandes?demande=55');
        await flushPromises();
        expect(fiche()).toContain('Accordée le 03/10/2026');
        expect(lien('/mes-prets?pret=9').text()).toContain('Voir le prêt');

        // L'éligibilité et la fiche du produit restent au personnel
        expect(appels.filter((a) => /\/eligibilite$|^GET \/produits-pret\/\d+$/.test(a.cle))).toEqual([]);
        expect(fiche()).not.toMatch(/éligib|endettement/i);

        await cliquer('Retour à mes demandes');
        expect(routeur.currentRoute.value.query).toEqual({});
        expect(page.find('#liste-mes-demandes').isVisible()).toBe(true);
    });

    it('demande introuvable : le message, et le retour', async () => {
        await ouvrir('/mes-demandes?demande=99');
        expect(fiche()).toContain('Cette demande n’existe pas, ou plus.');
        await cliquer('Retour à mes demandes');
        expect(routeur.currentRoute.value.query).toEqual({});
    });

    // ----- Annuler sa demande -----
    const ANNULEE_PAR_LUI = { ...EN_ATTENTE, statut: 'ANNULEE', motifDecision: 'Annulée par le client', dateDecision: '2026-12-11' };

    it('annule sans motif : corps vide, « Annulée par le client » sur la fiche relue', async () => {
        let lectures = 0;
        await ouvrir('/mes-demandes?demande=60', {
            'GET /demandes-pret/60': () => ({ donnees: ++lectures === 1 ? EN_ATTENTE : ANNULEE_PAR_LUI }),
            'POST /demandes-pret/60/annuler': { donnees: ANNULEE_PAR_LUI }
        });
        const lecturesListe = appelsListe().length;

        await cliquer('Annuler la demande');
        const fenetre = simple(ecran.find('#formulaire-annulation').text());
        expect(fenetre).toContain('Demande n° 60 : 800 000 FCFA sur 18 mois.');
        expect(fenetre).not.toContain('Client Essai');
        expect(fenetre).toContain('Facultatif : pourquoi vous retirez votre demande.');
        expect(fenetre).toContain('L’annulation est définitive.');
        // Motif facultatif : pas d'astérisque, 255 caractères au plus
        expect(ecran.find('#motif-annulation-libelle').text()).not.toContain('*');
        expect(ecran.find('#motif-annulation').attributes('maxlength')).toBe('255');

        await envoyerAnnulation();
        expect(appelsA('POST /demandes-pret/60/annuler')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret/60/annuler')[0].corps).toEqual({});
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
        expect(lectures).toBe(2);
        expect(fiche()).toContain('Annulée le 11/12/2026');
        expect(fiche()).toContain('Motif de l’annulation : Annulée par le client');
        expect(bouton('Annuler la demande')).toBeUndefined();
        expect(appelsListe().length).toBeGreaterThan(lecturesListe);
    });

    it('annule avec un motif', async () => {
        await ouvrir('/mes-demandes?demande=60', { 'POST /demandes-pret/60/annuler': { donnees: { ...ANNULEE_PAR_LUI, motifDecision: 'J’ai trouvé un autre financement' } } });
        await cliquer('Annuler la demande');
        await ecran.find('#motif-annulation').setValue('  J’ai trouvé un autre financement  ');
        await envoyerAnnulation();
        expect(appelsA('POST /demandes-pret/60/annuler')).toHaveLength(1);
        expect(appelsA('POST /demandes-pret/60/annuler')[0].corps).toEqual({ motif: 'J’ai trouvé un autre financement' });
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
    });

    it('demande décidée entre-temps : le refus dans la fenêtre, la fiche relue', async () => {
        const refus = 'La demande n°61 est accordée : seule une demande en attente peut être annulée.';
        let lectures = 0;
        await ouvrir('/mes-demandes?demande=61', {
            'GET /demandes-pret/61': () => ({ donnees: ++lectures === 1 ? DEPOSEE : { ...DEPOSEE, statut: 'VALIDE', idPret: 12, dateDecision: '2026-12-11' } }),
            'POST /demandes-pret/61/annuler': { statut: 400, donnees: { erreur: refus } }
        });
        await cliquer('Annuler la demande');
        await envoyerAnnulation();

        expect(lectures).toBe(2);
        expect(simple(ecran.find('#formulaire-annulation').text())).toContain(refus);
        expect(fiche()).toContain('Accordée le 11/12/2026');
        expect(lien('/mes-prets?pret=12')).toBeDefined();
        expect(bouton('Annuler la demande')).toBeUndefined();
        // La demande n'est plus en attente : la confirmation ne se relance pas
        expect(bouton('Confirmer l’annulation').attributes('disabled')).toBeDefined();
        await cliquer('Fermer');
        expect(ecran.find('#formulaire-annulation').exists()).toBe(false);
    });

    it('pas d’« Annuler la demande » sur une demande décidée', async () => {
        await ouvrir('/mes-demandes?demande=58', { 'GET /demandes-pret/50': { donnees: { ...EN_ATTENTE, idDemande: 50, statut: null } } });
        expect(fiche()).toContain('Refusée');
        expect(bouton('Annuler la demande')).toBeUndefined();
        for (const id of [57, 55]) {
            await routeur.push(`/mes-demandes?demande=${id}`);
            await flushPromises();
            expect(bouton('Annuler la demande'), `demande ${id}`).toBeUndefined();
        }
        // Une ancienne demande sans statut enregistré est en attente : elle s'annule
        await routeur.push('/mes-demandes?demande=50');
        await flushPromises();
        expect(fiche()).toContain('En attente');
        expect(bouton('Annuler la demande')).toBeDefined();
    });
});
