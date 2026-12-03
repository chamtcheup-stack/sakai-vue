import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import ConsoleFraude from './ConsoleFraude.vue';

// Le direct est remplacé : chaque ouverture est notée, et le test joue le rôle du serveur
const direct = vi.hoisted(() => ({ ouverts: [] }));
vi.mock('@/service/tempsReel', () => ({
    ouvrirTempsReel: (url, jeton, sujets, options) => {
        const connexion = { url, jeton, sujets, options, ferme: false, fermer: () => (connexion.ferme = true) };
        direct.ouverts.push(connexion);
        return connexion;
    }
}));

const SECRETARIAT = ['CONSULTER_CLIENTS', 'CONSULTER_REVENUS', 'GERER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE', 'GERER_AGENCES'];
const ADMIN = ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'CONSULTER_FRAUDE', 'CONSULTER_MIGRATION'];
const MOI = 9;

const operation = (montant, type = 'Retrait', idCompte = 12) => ({ montant, type, sens: 'DEBIT', date: '2026-12-03T09:40:00', libelle: 'Retrait au guichet', idCompte, numeroCompte: `CM00000000${idCompte}` });
const alerte = (idAlerte, scoreRisque, niveauRisque, dateCreation, autres = {}) => ({
    idAlerte,
    idTransaction: 100 + idAlerte,
    idClient: 5,
    scoreRisque,
    niveauRisque,
    motifs: 'Montant inhabituel : 900000 contre 45000 en moyenne ; Retrait juste après un dépôt',
    statut: 'Nouvelle',
    dateCreation,
    dateTraitement: null,
    idUtilisateurTraitant: null,
    scoreRegles: scoreRisque,
    scoreMl: null,
    origineDetection: 'REGLES',
    idModeleMl: null,
    typeModeleMl: null,
    raisonsMl: null,
    operation: operation(900000),
    nomClient: 'Mballa Jeanne',
    nomAnalyste: null,
    ...autres
});
// Dans le désordre : la page range les plus urgentes d'abord (score, puis la plus ancienne)
const ALERTES = () => [
    alerte(1, 60, 'MOYEN', '2026-12-03T09:00:00'),
    alerte(2, 85, 'ELEVE', '2026-12-03T09:45:00', { scoreMl: 91, origineDetection: 'REGLES+ML', idModeleMl: 3, typeModeleMl: 'SUPERVISE', raisonsMl: 'Montant très au-dessus des habitudes du client' }),
    alerte(3, 85, 'ELEVE', '2026-12-03T09:30:00', { idClient: 6, nomClient: 'Ndjock Zoé', operation: operation(250000, 'Virement', 14) })
];
const STATISTIQUES = { parNiveau: { MOYEN: 4, ELEVE: 2 }, parOrigine: { REGLES: 3, ML: 1, 'REGLES+ML': 2 }, alertesOuvertes: 3, confirmees: 5, fauxPositifs: 1, tauxFauxPositifs: 16.666 };
const LIAISON = { etat: 'CONNECTEE', depuis: '2026-12-03T08:00:00', essais: 0, prochainEssai: null, motif: null, secoursHttp: false, operationsEnAttente: 0 };

const ecran = new DOMWrapper(document.body);
const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');
let page;
let appels;

async function ouvrir(droits, reponses = {}) {
    appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil(droits === ADMIN ? 'ROLE_ADMIN' : 'ROLE_SECRETARIAT', droits, MOI) },
        'GET /fraude/alertes': () => ({ donnees: ALERTES() }),
        'GET /fraude/statistiques': { donnees: STATISTIQUES },
        'GET /fraude/connexion-ml': { donnees: LIAISON },
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    const vide = { render: () => null };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/fraude', component: ConsoleFraude },
            { path: '/clients', component: vide },
            { path: '/comptes', component: vide }
        ]
    });
    await router.push('/fraude');
    page = mount(ConsoleFraude, { global: { plugins: [PrimeVue, ToastService, router] }, attachTo: document.body });
    await flushPromises();
}

const ids = () => page.findAll('.carte-alerte').map((c) => c.attributes('id'));
const carte = (id) => page.find(`#alerte-${id}`);
const tuile = (libelle) => page.findAll('.tuile').find((t) => t.text().includes(libelle));
const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const enDirect = (message) => direct.ouverts.at(-1).sujets['/topic/fraude/alertes'](message);

async function cliquer(texte, dans = ecran) {
    await dans
        .findAll('button')
        .find((b) => b.text() === texte)
        .trigger('click');
    await flushPromises();
}

describe('console de fraude', () => {
    beforeEach(() => {
        direct.ouverts.length = 0;
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });
    afterEach(() => {
        page?.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('alertes ouvertes, les plus urgentes d’abord, avec leur opération', async () => {
        await ouvrir(SECRETARIAT);
        expect(ids()).toEqual(['alerte-3', 'alerte-2', 'alerte-1']);

        const premiere = simple(carte(3).text());
        for (const attendu of ['Ndjock Zoé', 'Virement de 250 000 FCFA', 'CM0000000014', 'Risque élevé', '85/100', 'Montant inhabituel : 900000 contre 45000 en moyenne', 'Nouvelle']) {
            expect(premiere).toContain(attendu);
        }
        expect(
            carte(3)
                .findAll('.motifs li')
                .map((m) => m.text())
        ).toEqual(['Montant inhabituel : 900000 contre 45000 en moyenne', 'Retrait juste après un dépôt']);
        expect(carte(3).find('a[href="/clients?client=6"]').exists()).toBe(true);
        expect(carte(3).find('a[href="/comptes?compte=14"]').exists()).toBe(true);

        // Les avis des règles et du modèle
        const deuxieme = simple(carte(2).text());
        for (const attendu of ['Règles et modèle', 'Modèle supervisé', '91', 'Montant très au-dessus des habitudes du client']) {
            expect(deuxieme).toContain(attendu);
        }

        // Les chiffres sur 30 jours, la liaison avec le service d'apprentissage, et le direct
        expect(tuile('Alertes ouvertes').text()).toContain('3');
        expect(tuile('Fraudes confirmées').text()).toContain('5');
        expect(simple(tuile('Faux positifs').text())).toContain('16,7 %');
        expect(tuile('Service d’apprentissage').text()).toContain('Ouverte');
        expect(Object.keys(direct.ouverts.at(-1).sujets).sort()).toEqual(['/topic/fraude/alertes', '/topic/fraude/connexion-ml']);
    });

    it('une alerte sans détail reste visible', async () => {
        await ouvrir(SECRETARIAT, { 'GET /fraude/alertes': { donnees: [alerte(4, 70, 'MOYEN', '2026-12-03T09:10:00', { operation: null, nomClient: null, idClient: null })] } });
        const texte = simple(carte(4).text());
        expect(texte).toContain('n° 104');
        expect(texte).toContain('—');
        expect(texte).toContain('Retrait juste après un dépôt');
        expect(carte(4).findAll('a')).toEqual([]);
    });

    it('une nouvelle alerte arrive en direct et les chiffres se rechargent', async () => {
        await ouvrir(SECRETARIAT);
        enDirect({ evenement: 'alerte_fraude', alerte: alerte(5, 95, 'ELEVE', '2026-12-03T10:00:00') });
        await flushPromises();
        expect(ids()).toEqual(['alerte-5', 'alerte-3', 'alerte-2', 'alerte-1']);
        expect(appelsA('GET /fraude/statistiques')).toHaveLength(2);

        // La même alerte reçue deux fois ne s'affiche qu'une fois
        enDirect({ evenement: 'alerte_fraude', alerte: alerte(5, 95, 'ELEVE', '2026-12-03T10:00:00') });
        await flushPromises();
        expect(ids()).toHaveLength(4);
    });

    it('traitée ailleurs, l’alerte disparaît ; prise ailleurs, elle montre l’analyste', async () => {
        await ouvrir(SECRETARIAT);
        enDirect({ evenement: 'alerte_fraude_maj', alerte: { ...ALERTES()[0], statut: 'Faux positif', idUtilisateurTraitant: 7, nomAnalyste: 'Ngo Awa' } });
        await flushPromises();
        expect(ids()).toEqual(['alerte-3', 'alerte-2']);

        // Le détail manquait dans le message (lecture en échec) : celui déjà affiché est gardé
        enDirect({ evenement: 'alerte_fraude_maj', alerte: { ...ALERTES()[2], statut: 'En revue', idUtilisateurTraitant: 7, nomAnalyste: 'Ngo Awa', operation: null, nomClient: null } });
        await flushPromises();
        const texte = simple(carte(3).text());
        expect(texte).toContain('En revue par Ngo Awa');
        expect(texte).toContain('Ndjock Zoé');
        expect(texte).toContain('CM0000000014');
    });

    it('Secrétariat : prend en charge, puis confirme après la boîte de dialogue', async () => {
        await ouvrir(SECRETARIAT, {
            'POST /fraude/alertes/3/prendre-en-charge': { donnees: { ...ALERTES()[2], statut: 'En revue', idUtilisateurTraitant: MOI, nomAnalyste: 'Compte Essai' } },
            'POST /fraude/alertes/3/traiter': (appel) => ({ donnees: { ...ALERTES()[2], statut: appel.corps.decision, idUtilisateurTraitant: MOI } })
        });
        await cliquer('Prendre en charge', carte(3));
        expect(appelsA('POST /fraude/alertes/3/prendre-en-charge')).toHaveLength(1);
        expect(simple(carte(3).text())).toContain('En revue par vous');

        await cliquer('Fraude confirmée', carte(3));
        expect(appelsA('POST /fraude/alertes/3/traiter')).toEqual([]); // rien avant la confirmation
        const boite = simple(ecran.find('.p-dialog').text());
        expect(boite).toContain('définitive');
        expect(boite).toContain('modèle supervisé');

        await cliquer('Confirmer la fraude');
        expect(appelsA('POST /fraude/alertes/3/traiter')[0].corps).toEqual({ decision: 'Confirmée' });
        expect(carte(3).exists()).toBe(false);
        expect(page.text()).toContain('Alerte n° 3 classée : fraude confirmée.');
        expect(appelsA('GET /fraude/statistiques')).toHaveLength(2);
    });

    it('une alerte en revue chez un autre analyste : la décision le rappelle', async () => {
        await ouvrir(SECRETARIAT, { 'GET /fraude/alertes': () => ({ donnees: [alerte(6, 50, 'MOYEN', '2026-12-03T08:00:00', { statut: 'En revue', idUtilisateurTraitant: 7, nomAnalyste: 'Ngo Awa' })] }) });
        expect(simple(carte(6).text())).toContain('En revue par Ngo Awa');
        expect(
            carte(6)
                .findAll('button')
                .map((b) => b.text())
        ).toEqual(['Fraude confirmée', 'Faux positif']);
        await cliquer('Faux positif', carte(6));
        expect(simple(ecran.find('.p-dialog').text())).toContain('Cette alerte est en revue par Ngo Awa');
        expect(bouton('Confirmer le faux positif')).toBeTruthy();
    });

    it('alerte déjà prise par un autre analyste : le refus s’affiche et la liste se recharge', async () => {
        await ouvrir(SECRETARIAT, { 'POST /fraude/alertes/3/prendre-en-charge': { statut: 409, donnees: { erreur: 'Cette alerte est déjà en revue (utilisateur n°7)' } } });
        await cliquer('Prendre en charge', carte(3));
        expect(page.text()).toContain('Cette alerte est déjà en revue (utilisateur n°7)');
        expect(appelsA('GET /fraude/alertes')).toHaveLength(2);
    });

    it('administrateur : lecture seule, sans outils', async () => {
        await ouvrir(ADMIN, { 'GET /fraude/alertes': () => ({ donnees: [...ALERTES(), alerte(6, 50, 'MOYEN', '2026-12-03T08:00:00', { statut: 'En revue', idUtilisateurTraitant: 7, nomAnalyste: 'Ngo Awa' })] }) });
        expect(ids()).toHaveLength(4);
        for (const action of ['Prendre en charge', 'Fraude confirmée', 'Faux positif', 'Analyser', 'Lancer le rattrapage']) {
            expect(bouton(action), action).toBeUndefined();
        }
        expect(page.find('#outils-fraude').exists()).toBe(false);
        expect(carte(3).find('a[href="/clients?client=6"]').exists()).toBe(true);
    });

    it('outils : analyse d’une opération (204 : aucune alerte) et rattrapage sur 60 minutes', async () => {
        await ouvrir(SECRETARIAT, {
            'POST /fraude/analyser/104': { statut: 204 },
            'POST /fraude/analyser/107': { donnees: alerte(7, 75, 'ELEVE', '2026-12-03T10:05:00') },
            'POST /fraude/rattrapage': { donnees: { transactionsAnalysees: 12, alertesCreees: 2 } }
        });
        // Un numéro manquant est refusé avant l'envoi
        await page.find('#formulaire-analyse').trigger('submit');
        await flushPromises();
        expect(page.find('#operation-analyse-erreur').text()).toContain('Saisissez le numéro de l’opération');

        await page.find('#operation-analyse').setValue('104');
        await page.find('#formulaire-analyse').trigger('submit');
        await flushPromises();
        expect(appelsA('POST /fraude/analyser/104')).toHaveLength(1);
        expect(page.text()).toContain('Aucune nouvelle alerte pour l’opération n° 104');

        await page.find('#operation-analyse').setValue('107');
        await page.find('#formulaire-analyse').trigger('submit');
        await flushPromises();
        expect(page.text()).toContain('Alerte n° 7 créée pour l’opération n° 107');
        expect(ids()).toContain('alerte-7');

        await page.find('#formulaire-rattrapage').trigger('submit');
        await flushPromises();
        expect(appelsA('POST /fraude/rattrapage')[0].params).toEqual({ minutes: 60 });
        expect(simple(page.text())).toContain('12 opérations analysées, 2 alertes créées');
    });

    it('une alerte reçue en direct pendant la lecture de la liste n’est pas perdue', async () => {
        let liberer;
        const retenue = new Promise((resolve) => (liberer = resolve));
        await ouvrir(SECRETARIAT, {
            'GET /fraude/alertes': async () => {
                await retenue;
                return { donnees: ALERTES() };
            }
        });
        enDirect({ evenement: 'alerte_fraude', alerte: alerte(5, 95, 'ELEVE', '2026-12-03T10:00:00') });
        liberer();
        await flushPromises();
        expect(ids()).toEqual(['alerte-5', 'alerte-3', 'alerte-2', 'alerte-1']);
    });
});
