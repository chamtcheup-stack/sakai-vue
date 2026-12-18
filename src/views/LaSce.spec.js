import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import LaSce from './LaSce.vue';

// Chart.js dessine sur un canevas, que le navigateur simulé n'a pas : on garde seulement ce qui lui est donné
const FauxGraphique = { name: 'Chart', props: ['type', 'data', 'options', 'canvasProps'], template: '<div class="faux-graphique"></div>' };

const PRESENTATION = {
    agences: [
        { nom: 'Agence Akwa', ville: 'Douala', adresse: 'Bd de la Liberté', telephone: '+237 699 00 00 00', ouverture: '2015-03-02' },
        { nom: 'Agence Centre', ville: 'Yaoundé', adresse: null, telephone: null, ouverture: null }
    ],
    produits: [{ nom: 'Crédit auto', type: 'Consommation', tauxInteret: 9.5, dureeMinMois: 12, dureeMaxMois: 60, montantMin: 500000, montantMax: 15000000 }]
};

const INDICATEURS = {
    du: '2025-11-29',
    au: '2026-11-28',
    reference: '2026-11-28',
    genereLe: '2026-11-28T10:00:00',
    familles: [
        {
            code: 'pilotage',
            titre: 'Pilotage',
            objectif: 'Suivre la collecte et le guichet.',
            indicateurs: [
                { nom: 'Taux de recouvrement', valeur: 0.875, format: 'POURCENT', etat: 'ATTENTION', commentaire: 'Sous l’objectif de 90 %', definition: null, cle: false },
                { nom: 'Clients', valeur: 1000, format: 'ENTIER', etat: 'INFO', commentaire: null, definition: 'Clients inscrits', cle: true },
                { nom: 'Collecte nette', valeur: 2500000, format: 'MONTANT', etat: 'BON', commentaire: null, definition: null, cle: false }
            ],
            graphiques: [
                {
                    titre: 'Entrées et sorties par mois (FCFA)',
                    type: 'LIGNES',
                    categories: ['2026-10', '2026-11'],
                    series: [
                        { nom: 'Entrées', valeurs: [1000000, 1200000] },
                        { nom: 'Sorties', valeurs: [800000, null] }
                    ]
                },
                { titre: 'Montants par type d’opération', type: 'SECTEURS', categories: ['Dépôt', 'Retrait', 'Virement'], series: [{ nom: 'Montant', valeurs: [300, 900, 500] }] },
                { titre: 'Opérations par heure de la journée', type: 'BARRES', categories: ['8 h', '9 h'], series: [{ nom: 'Opérations', valeurs: [12, 30] }] }
            ]
        },
        { code: 'credit', titre: 'Crédit', objectif: '', indicateurs: [], graphiques: [] }
    ]
};

let page;
let appels;

async function ouvrir(reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_FINANCES', ['INDICATEURS_PILOTAGE']) },
        'GET /sce/presentation': { donnees: PRESENTATION },
        'GET /analyses/indicateurs': { donnees: INDICATEURS },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    page = mount(LaSce, { global: { plugins: [PrimeVue], stubs: { Chart: FauxGraphique } }, attachTo: document.body });
    await flushPromises();
}

const simple = (texte) => texte.replace(/[\u00a0\u202f]/g, ' ');
const tuile = (nom) => page.findAll('.tuile').find((t) => t.text().includes(nom));
const graphique = (titre) => page.findAll('.graphique').find((g) => g.text().includes(titre));
const iso = (jour) => `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}`;

describe('page La SCE', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));

    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('présente les agences et les produits de prêt', async () => {
        await ouvrir();
        const texte = simple(page.text());
        expect(texte).toContain('2 agence(s) dans 2 ville(s).');
        expect(texte).toContain('Agence Akwa');
        expect(texte).toContain('Bd de la Liberté, Douala');
        expect(texte).toContain('ouverte le 02/03/2015');
        expect(page.find('a[href="tel:+237699000000"]').exists()).toBe(true);
        expect(texte).toContain('Crédit auto');
        expect(texte).toContain('9,5 %');
        expect(texte).toContain('12 à 60 mois');
        expect(texte).toContain('500 000 FCFA à 15 000 000 FCFA');
    });

    it('demande les 12 derniers mois par défaut', async () => {
        await ouvrir();
        const debut = new Date();
        debut.setFullYear(debut.getFullYear() - 1);
        debut.setDate(debut.getDate() + 1);
        expect(appels.find((a) => a.cle === 'GET /analyses/indicateurs').params).toEqual({ du: iso(debut), au: iso(new Date()) });
        expect(page.text()).toContain('Du 29/11/2025 au 28/11/2026');
    });

    it('recalcule sur la période choisie', async () => {
        await ouvrir();
        await page.findComponent({ name: 'Select' }).vm.$emit('update:modelValue', 'mois');
        await flushPromises();
        const debut = new Date();
        debut.setDate(debut.getDate() - 29);
        expect(appels.filter((a) => a.cle === 'GET /analyses/indicateurs').at(-1).params).toEqual({ du: iso(debut), au: iso(new Date()) });
    });

    it('montre chaque indicateur mis en forme, l’indicateur clé d’abord, l’état avec un libellé', async () => {
        await ouvrir();
        expect(page.findAll('.tuile')[0].text()).toContain('Clients');
        expect(simple(tuile('Clients').text())).toContain('1 000');
        expect(tuile('Clients').find('.statut').exists()).toBe(false); // purement informatif : pas d'état
        expect(simple(tuile('Taux de recouvrement').text())).toContain('87,5 %');
        expect(tuile('Taux de recouvrement').text()).toContain('À surveiller');
        expect(tuile('Taux de recouvrement').find('.statut i').classes()).toContain('pi-exclamation-triangle');
        expect(tuile('Taux de recouvrement').text()).toContain('Sous l’objectif de 90 %');
        expect(simple(tuile('Collecte nette').text())).toContain('2 500 000 FCFA');
        expect(page.findAll('[role="tab"]').map((o) => o.text())).toEqual(['Pilotage', 'Crédit']);
    });

    it('dessine les graphiques selon les règles : légende dès 2 séries, barres fines, secteurs en barres triées', async () => {
        await ouvrir();
        const lignes = graphique('Entrées et sorties').findComponent(FauxGraphique).props();
        expect(lignes.type).toBe('line');
        expect(lignes.options.plugins.legend.display).toBe(true);
        expect(lignes.data.datasets.map((d) => d.borderColor)).toEqual(['#257de0', '#f47230']);
        expect(lignes.data.datasets[0].borderWidth).toBe(2);

        const secteurs = graphique('Montants par type').findComponent(FauxGraphique).props();
        expect(secteurs.type).toBe('bar');
        expect(secteurs.options.indexAxis).toBe('y');
        expect(secteurs.data.labels).toEqual(['Retrait', 'Virement', 'Dépôt']);
        expect(secteurs.options.plugins.legend.display).toBe(false);

        const barres = graphique('Opérations par heure').findComponent(FauxGraphique).props();
        expect(barres.options.indexAxis).toBe('x');
        expect(barres.data.datasets[0]).toMatchObject({ maxBarThickness: 24, borderRadius: 4, borderSkipped: 'start' });
        expect(barres.canvasProps['aria-label']).toContain('Opérations par heure de la journée');
    });

    it('donne chaque graphique en tableau', async () => {
        await ouvrir();
        await graphique('Entrées et sorties')
            .findAll('button')
            .find((b) => b.text() === 'Voir le tableau')
            .trigger('click');
        const tableau = graphique('Entrées et sorties').find('table');
        expect(simple(tableau.text())).toContain('1 000 000 FCFA');
        expect(tableau.findAll('th[scope="col"]').map((t) => t.text())).toEqual(['', 'Entrées', 'Sorties']);
        expect(tableau.findAll('tbody tr')[1].text()).toContain('—'); // valeur absente
    });

    it('dit poliment qu’un rôle sans chiffres n’en a pas', async () => {
        await ouvrir({ 'GET /analyses/indicateurs': { statut: 403, donnees: { erreur: 'Accès refusé' } } });
        expect(page.text()).toContain('Votre rôle ne donne accès à aucun chiffre de l’activité');
        expect(page.findComponent({ name: 'Select' }).exists()).toBe(false);
        expect(page.text()).toContain('Agence Akwa'); // la présentation reste
    });
});

// ------------------------------------------------------------------ produits : pièces exigées et édition (2026-12-18)
const ecran = new DOMWrapper(document.body);
const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}
async function saisirNombre(id, valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((c) => c.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}
const ENGAGEMENTS = { 'GET /moi': { donnees: profil('ROLE_ENGAGEMENTS', ['INDICATEURS_CREDIT', 'CONSULTER_PRODUITS', 'GERER_PRODUITS']) } };
const AUTO = { idProduit: 3, nomProduit: 'Crédit auto', typeProduit: 'Consommation', tauxInteret: 9.5, dureeMinMois: 12, dureeMaxMois: 60, montantMin: 500000, montantMax: 15000000, piecesExigees: [] };

describe('page La SCE : les produits de prêt', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('tout le personnel voit les pièces exigées de chaque produit', async () => {
        const produits = [
            { ...PRESENTATION.produits[0], piecesExigees: ['Pièce d’identité', 'Bulletin de salaire'] },
            { nom: 'Prêt scolaire', type: null, tauxInteret: 9, dureeMinMois: 6, dureeMaxMois: 12, montantMin: 100000, montantMax: 1500000, piecesExigees: [] }
        ];
        await ouvrir({ 'GET /sce/presentation': { donnees: { ...PRESENTATION, produits } } });
        const texte = simple(page.find('[aria-labelledby="titre-produits"]').text());
        expect(texte).toContain('Pièces exigées');
        expect(texte).toContain('Pièce d’identité, Bulletin de salaire');
        expect(texte).toContain('Aucune');
        expect(bouton('Ajouter un produit')).toBeUndefined();
        expect(bouton('Modifier Crédit auto')).toBeUndefined();
        expect(appels.some((a) => a.cle === 'GET /produits-pret')).toBe(false);
    });

    it('Engagements : modifient un produit et ses pièces exigées, proposées ou écrites', async () => {
        await ouvrir({ ...ENGAGEMENTS, 'GET /produits-pret': { donnees: [AUTO] }, 'PUT /produits-pret/3': (appel) => ({ donnees: { ...AUTO, ...appel.corps } }) });
        await cliquer('Modifier Crédit auto');
        expect(ecran.find('#nom-produit').element.value).toBe('Crédit auto');
        await ecran.find('#piece-produit-0').trigger('change');
        await ecran.find('#autre-piece').setValue('Attestation de travail');
        await cliquer('Ajouter cette pièce');
        await ecran.find('#formulaire-produit').trigger('submit');
        await flushPromises();

        const [envoi] = appels.filter((a) => a.cle === 'PUT /produits-pret/3');
        expect(envoi.corps).toEqual({
            nomProduit: 'Crédit auto',
            typeProduit: 'Consommation',
            tauxInteret: 9.5,
            dureeMinMois: 12,
            dureeMaxMois: 60,
            montantMin: 500000,
            montantMax: 15000000,
            piecesExigees: ['Pièce d’identité', 'Attestation de travail']
        });
        expect(simple(page.text())).toContain('Produit enregistré : Crédit auto.');
        expect(appels.filter((a) => a.cle === 'GET /sce/presentation')).toHaveLength(2);
    });

    it('Engagements : ajoutent un produit ; un refus du serveur va sous son champ', async () => {
        const refus = 'Le montant minimal dépasse le montant maximal.';
        await ouvrir({ ...ENGAGEMENTS, 'GET /produits-pret': { donnees: [AUTO] }, 'POST /produits-pret': { statut: 400, donnees: { erreur: 'Données invalides', champs: { montantMin: refus } } } });
        await cliquer('Ajouter un produit');
        await ecran.find('#nom-produit').setValue('Crédit vacances');
        await saisirNombre('taux-produit', 11);
        await saisirNombre('duree-min-produit', 3);
        await saisirNombre('duree-max-produit', 12);
        await saisirNombre('montant-min-produit', 900000);
        await saisirNombre('montant-max-produit', 500000);
        await ecran.find('#formulaire-produit').trigger('submit');
        await flushPromises();

        const [envoi] = appels.filter((a) => a.cle === 'POST /produits-pret');
        expect(envoi.corps).toMatchObject({ nomProduit: 'Crédit vacances', tauxInteret: 11, dureeMinMois: 3, dureeMaxMois: 12, montantMin: 900000, montantMax: 500000, piecesExigees: [] });
        expect(ecran.find('#montant-min-produit-erreur').text()).toBe(refus);
        expect(ecran.find('#formulaire-produit').exists()).toBe(true);
    });
});
