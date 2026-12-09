import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { pourcent } from '@/service/format';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import ModelesFraude from './ModelesFraude.vue';

// Le direct est remplacé : chaque ouverture est notée, et le test joue le rôle du serveur
const direct = vi.hoisted(() => ({ ouverts: [] }));
vi.mock('@/service/tempsReel', () => ({
    ouvrirTempsReel: (url, jeton, sujets, options) => {
        const connexion = { url, jeton, sujets, options, ferme: false, fermer: () => (connexion.ferme = true) };
        direct.ouverts.push(connexion);
        return connexion;
    }
}));

const ADMIN = ['CONSULTER_MIGRATION', 'GERER_UTILISATEURS', 'CONSULTER_FRAUDE', 'GERER_MODELES'];

// Les mêmes champs que les vraies réponses du serveur (copie jetable, 2026-12-09)
const CONFIGURATION = { active: true, mode: 'OBSERVATION', url: 'http://127.0.0.1:8011', niveauMoyen: 30, niveauEleve: 60 };
const SANTE = () => ({
    statut: 'OK',
    base: 'OK',
    modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }],
    connexionsTempsReel: 1,
    cleExigee: true,
    quatreYeux: true,
    versions: { python: '3.14.6', 'scikit-learn': '1.9.1', numpy: '2.5.4', skops: '0.16.0' }
});
const LIAISON = { etat: 'CONNECTEE', depuis: '2026-12-09T06:32:07', essais: 0, prochainEssai: null, motif: null, secoursHttp: false, operationsEnAttente: 0 };
const UTILISATEURS = [
    { idUtilisateur: 1, nomUtilisateur: 'essai.admin', role: { nomRole: 'ROLE_ADMIN' } },
    { idUtilisateur: 2, nomUtilisateur: 'essai.admin2', role: { nomRole: 'ROLE_ADMIN' } }
];
// Le message du serveur Java quand le service Python ne répond pas (ClientServiceMl)
const MESSAGE_ARRET = "Service d'apprentissage injoignable à http://127.0.0.1:8011 : vérifiez qu'il est lancé (lancer_service.bat).";
const ARRETE = { statut: 503, donnees: { erreur: MESSAGE_ARRET } };

const modele = (idModele, typeModele, statut, autres = {}) => ({
    idModele,
    typeModele,
    algorithme: typeModele === 'ANOMALIE' ? 'IsolationForest' : 'HistGradientBoostingClassifier',
    statut,
    dateCreation: '2026-12-01T10:00:00',
    entrainePar: 1,
    periodeDebut: '2025-12-01T08:00:00',
    periodeFin: '2026-11-30T18:00:00',
    nbExemples: 314,
    nbFraudes: 0,
    metriques: { bloquant: [], avertissements: [] },
    seuils: { moyen: 0.98, eleve: 0.995 },
    dateActivation: null,
    approuvePar: null,
    commentaireActivation: null,
    dateRetrait: null,
    retirePar: null,
    motifRetrait: null,
    versionsLogiciels: { python: '3.14.6' },
    empreinteSha256: 'f38978c0ed7f00b80d68a67f140eaa1600eae9c3be6674e4fd550fb5dfe1081d',
    ...autres
});

// Dans le désordre : la page range elle-même le plus récent d'abord
const REGISTRE = () => [
    modele(7, 'ANOMALIE', 'ACTIF', { dateActivation: '2026-12-02T08:30:00', approuvePar: 2, metriques: { bloquant: [], avertissements: ['Peu d’opérations.', 'Comportement changé.'] } }),
    modele(4, 'ANOMALIE', 'RETIRE', { dateCreation: '2026-11-20T09:00:00', dateActivation: '2026-11-21T09:00:00', approuvePar: 2, dateRetrait: '2026-12-02T08:30:00', retirePar: 2, motifRetrait: 'Remplacé par le n° 7' }),
    modele(9, 'ANOMALIE', 'CANDIDAT', { dateCreation: '2026-12-08T15:00:00', entrainePar: 2, metriques: { bloquant: [], avertissements: ['Peu d’opérations.'] } }),
    modele(8, 'SUPERVISE', 'REJETE', { dateCreation: '2026-12-05T11:00:00', entrainePar: 9, nbExemples: 1200, nbFraudes: 40, metriques: { bloquant: ['La précision moyenne reste trop basse.'], avertissements: [] } })
];

// Les fiches (GET /fraude/ml/modeles/{id}) ajoutent les caractéristiques et le journal
const ficheDetecteur = () => ({
    ...modele(12, 'ANOMALIE', 'CANDIDAT', {
        dateCreation: '2026-12-09T06:32:40',
        entrainePar: 1,
        periodeDebut: '2025-12-09T08:26:00',
        periodeFin: '2026-12-05T08:56:00',
        metriques: { bloquant: [], nbControle: 63, nbOperations: 314, avertissements: [], fraudesConnues: 4, tauxAlerteAttendu: 0.02, tauxAlerteControle: 0.0635, tauxAlerteEleveAttendu: 0.005, fraudesConnuesDetectees: 3 }
    }),
    caracteristiques: [
        { nom: 'montant_log', libelle: 'Taille du montant (échelle logarithmique)', valeurReference: 5.523416605395226 },
        { nom: 'heure_inhabituelle', libelle: 'Heure inhabituelle pour ce client (0 = habituelle, 1 = jamais vue)', valeurReference: 0 }
    ],
    journal: [{ date: '2026-12-09T06:32:40', action: 'ENTRAINEMENT', idUtilisateur: 1, commentaire: null }]
});
const ficheSupervise = () => ({
    ...modele(13, 'SUPERVISE', 'ACTIF', {
        nbExemples: 1200,
        nbFraudes: 40,
        dateActivation: '2026-12-02T08:30:00',
        approuvePar: 2,
        commentaireActivation: 'Validé en comité des risques',
        metriques: {
            methodeValidation: 'Découpage temporel : apprentissage sur les 75 % les plus anciennes',
            nbValidation: 400,
            nbFraudesValidation: 20,
            prAuc: 0.81234,
            rocAuc: 0.95,
            tauxPositifs: 0.05,
            seuilMoyen: 0.3,
            seuilEleve: null,
            rappelSeuilMoyen: 0.8,
            precisionSeuilMoyen: 0.4,
            rappelSeuilEleve: null,
            precisionSeuilEleve: null,
            matriceConfusionSeuilMoyen: { vraisPositifs: 16, fauxPositifs: 24, fauxNegatifs: 4, vraisNegatifs: 356 },
            tauxAlerteNormales: 0.063,
            maturiteJours: 30,
            avertissements: [],
            bloquant: [],
            nouvelleMesure: 7
        },
        seuils: { moyen: 0.3, eleve: null }
    }),
    caracteristiques: [],
    journal: [
        { date: '2026-12-01T10:00:00', action: 'ENTRAINEMENT', idUtilisateur: 1, commentaire: null },
        { date: '2026-12-02T08:30:00', action: 'ACTIVATION', idUtilisateur: 2, commentaire: 'Validé en comité des risques' }
    ]
});
const FICHES = () => ({
    12: ficheDetecteur(),
    13: ficheSupervise(),
    // Retiré, puis rejeté : la même date et le même champ du serveur, un libellé différent
    14: { ...ficheDetecteur(), idModele: 14, statut: 'RETIRE', entrainePar: 2, dateActivation: '2026-12-02T08:30:00', approuvePar: 1, dateRetrait: '2026-12-08T17:00:00', retirePar: 2, motifRetrait: 'Trop de fausses alertes' },
    15: { ...ficheDetecteur(), idModele: 15, statut: 'REJETE', dateRetrait: '2026-12-08T17:05:00', retirePar: 2, motifRetrait: 'Doublon du n° 14' },
    // Un candidat entraîné par l'autre administrateur
    16: { ...ficheDetecteur(), idModele: 16, entrainePar: 2 }
});

// La surveillance (GET /fraude/ml/surveillance?jours=) : par défaut, le n° 7 avec trop peu d'opérations notées
const suivi = (idModele, typeModele, autres = {}) => ({
    idModele,
    typeModele,
    dateActivation: '2026-12-02T08:30:00',
    nbOperationsNotees: 12,
    indiceStabilite: null,
    interpretation: "Pas assez d'opérations notées sur 30 jours (minimum 50)",
    tauxAlerteObserve: null,
    tauxAlerteAttendu: 0.02,
    performanceProduction: { confirmees: 0, fauxPositifs: 0, precisionObservee: null },
    ...autres
});
const SURVEILLANCE = () => [suivi(7, 'ANOMALIE')];

const REPONSES = () => ({
    'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
    'GET /moi': { donnees: profil('ROLE_ADMIN', ADMIN, 1) },
    'GET /fraude/ml/configuration': { donnees: CONFIGURATION },
    'GET /fraude/ml/sante': () => ({ donnees: SANTE() }),
    'GET /fraude/ml/modeles': () => ({ donnees: registre }),
    'GET /fraude/connexion-ml': { donnees: LIAISON },
    'GET /utilisateurs': { donnees: UTILISATEURS },
    'GET /fraude/ml/surveillance': (appel) => ({ donnees: { date: '2026-12-09T10:00:00', periodeJours: appel.params.jours, modeles: surveillance } }),
    ...Object.fromEntries(Object.keys(fiches).map((id) => [`GET /fraude/ml/modeles/${id}`, () => ({ donnees: fiches[id] })]))
});
const TOUT_RELU = ['GET /fraude/connexion-ml', 'GET /fraude/ml/configuration', 'GET /fraude/ml/modeles', 'GET /fraude/ml/sante', 'GET /fraude/ml/surveillance', 'GET /utilisateurs'];

const ecran = new DOMWrapper(document.body);
let page;
let router;
let appels;
let registre;
let fiches;
let surveillance;

async function ouvrir(reponses = {}, adresse = '/modeles-fraude') {
    appels = fauxServeur({ ...REPONSES(), ...reponses });
    await connecter(ESPACE_PERSONNEL, 'essai.admin@sce.test', 'secret-1');
    router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/modeles-fraude', name: 'modeles', component: ModelesFraude }] });
    await router.push(adresse);
    page = mount(ModelesFraude, { global: { plugins: [PrimeVue, ToastService, router], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

function fermer() {
    page?.unmount();
    page = null;
    deconnecter();
    document.body.innerHTML = '';
}

const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const tuile = (libelle) => page.findAll('.tuile').find((t) => t.find('.tuile-libelle').text() === libelle);
const valeurTuile = (libelle) => tuile(libelle)?.find('.tuile-valeur').text();
const reglage = (nom) =>
    page
        .findAll('#reglages-modeles dt')
        .find((dt) => dt.text() === nom)
        ?.element.nextElementSibling.textContent.trim();
const lignes = () => page.findAll('#registre-modeles table tbody tr');
const numerosAffiches = () => lignes().map((l) => l.find('td').text());
const ligne = (numero) => lignes().find((l) => l.find('td').text() === String(numero));
const cellule = (numero, colonne) => ligne(numero).findAll('td')[colonne].text();
const messageAvecReessayer = () => ecran.findAll('.p-message').find((m) => m.text().includes('Réessayer'));
const detail = (nom) =>
    page
        .findAll('#fiche-modele dt')
        .find((dt) => dt.text() === nom)
        ?.element.nextElementSibling.textContent.trim();
const rangees = (selecteur) => page.findAll(`${selecteur} tbody tr`).map((tr) => tr.findAll('th, td').map((c) => c.text()));
const actions = () => page.findAll('#fiche-modele .actions-modele button').map((b) => b.text());

async function aller(adresse) {
    await router.push(adresse);
    await flushPromises();
}

const dialogue = (titre) => ecran.findAll('.p-dialog').find((d) => d.find('.p-dialog-title').text() === titre);

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

async function choisirType(valeur) {
    page.findAllComponents({ name: 'RadioButton' })
        .find((r) => r.props('value') === valeur)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

async function saisirNombre(id, valeur) {
    page.findAllComponents({ name: 'InputNumber' })
        .find((n) => n.props('inputId') === id)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

const carteSuivi = (numero) => page.findAll('#surveillance-modeles .carte-surveillance').find((c) => c.find('h3').text().endsWith(`modèle n° ${numero}`));
const valeurSuivi = (numero, nom) =>
    carteSuivi(numero)
        .findAll('dt')
        .find((dt) => dt.text() === nom)
        ?.element.nextElementSibling.textContent.trim();

async function choisirPeriode(jours) {
    page.findAllComponents({ name: 'SelectButton' })
        .find((s) => s.attributes('aria-labelledby') === 'periode-surveillance-libelle')
        .vm.$emit('update:modelValue', jours);
    await flushPromises();
}

// Le service garde l'activation ou le retrait, et rend la fiche du modèle à jour
const activation = (id) => () => {
    fiches[id] = { ...fiches[id], statut: 'ACTIF', dateActivation: '2026-12-09T11:00:00', approuvePar: 1 };
    return { donnees: fiches[id] };
};
const retrait = (id, statut) => (appel) => {
    fiches[id] = { ...fiches[id], statut, dateRetrait: '2026-12-09T11:00:00', retirePar: 1, motifRetrait: appel.corps.motif };
    return { donnees: fiches[id] };
};

async function evenement(message) {
    direct.ouverts.at(-1).sujets['/topic/fraude/modeles'](message);
    await flushPromises();
}

async function choisir(labelId, valeur) {
    page.findAllComponents({ name: 'Select' })
        .find((s) => s.props('labelId') === labelId)
        .vm.$emit('update:modelValue', valeur);
    await flushPromises();
}

describe('modèles de fraude', () => {
    beforeEach(() => {
        direct.ouverts.length = 0;
        registre = REGISTRE();
        fiches = FICHES();
        surveillance = SURVEILLANCE();
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
    });

    afterEach(fermer);

    it('tuiles : service, liaison, modèles actifs, emploi, candidats', async () => {
        await ouvrir();
        expect(valeurTuile('Service d’apprentissage')).toBe('En service');
        expect(tuile('Service d’apprentissage').text()).toContain('Répond');
        expect(tuile('Service d’apprentissage').text()).toContain('1 connexion(s) en direct');
        expect(valeurTuile('Liaison en direct')).toBe('Ouverte');
        expect(valeurTuile('Détecteur d’anomalies actif')).toBe('Modèle n° 7');
        expect(tuile('Détecteur d’anomalies actif').text()).toContain('actif depuis le 02/12/2026');
        expect(valeurTuile('Modèle supervisé actif')).toBe('Aucun');
        expect(tuile('Modèle supervisé actif').text()).toContain('Les règles décident seules pour ce type.');
        expect(tuile('Modèle supervisé actif').find('.statut-attention').exists()).toBe(true);
        expect(valeurTuile('Emploi par la banque')).toBe('Observation');
        expect(tuile('Emploi par la banque').text()).toContain('seules les règles décident');
        expect(valeurTuile('À approuver')).toBe('1');
        expect(tuile('À approuver').find('.statut-attention').exists()).toBe(true);
    });

    it('réglages en lecture, avec ceux du service', async () => {
        await ouvrir();
        expect(reglage('Modèle employé')).toBe('Oui');
        expect(reglage('Mode')).toBe('Observation');
        expect(reglage('Adresse du service')).toBe('http://127.0.0.1:8011');
        expect(reglage('Niveau d’alerte moyen')).toBe('30 sur 100');
        expect(reglage('Niveau d’alerte élevé')).toBe('60 sur 100');
        expect(reglage('Quatre yeux exigés')).toBe('Oui');
        expect(reglage('Clé de service exigée')).toBe('Oui');
        expect(reglage('Versions du service')).toBe('python 3.14.6 · scikit-learn 1.9.1 · numpy 2.5.4 · skops 0.16.0');
        const reglages = page.find('#reglages');
        expect(reglages.text()).toContain('application.properties');
        expect(reglages.text()).toContain('variables d’environnement');
        // En lecture seule : rien à saisir
        expect(reglages.findAll('input, select, textarea')).toHaveLength(0);
    });

    it('registre : le plus récent d’abord, filtres par type et statut sans nouvel appel', async () => {
        await ouvrir();
        expect(page.findAll('#registre-modeles table thead th').map((th) => th.text())).toEqual(['N°', 'Type', 'Statut', 'Entraîné le', 'Par', 'Période d’apprentissage', 'Exemples', 'Signal']);
        expect(numerosAffiches()).toEqual(['9', '8', '7', '4']);
        expect(cellule(7, 1)).toBe('Détecteur d’anomalies');
        expect(cellule(7, 2)).toBe('Actif');
        expect(cellule(7, 3)).toContain('01/12/2026');
        expect(cellule(7, 5)).toBe('du 01/12/2025 au 30/11/2026');
        expect(cellule(7, 6)).toBe('314 opérations');
        expect(cellule(7, 7)).toBe('2 avertissements');
        expect(cellule(9, 7)).toBe('1 avertissement');
        expect(cellule(4, 7)).toBe('—');
        expect(cellule(8, 1)).toBe('Modèle supervisé');
        expect(cellule(8, 2)).toBe('Rejeté');
        expect(cellule(8, 6)).toMatch(/^1\s200 opérations, 40 fraudes$/);
        expect(cellule(8, 7)).toBe('Activation bloquée');
        // Le numéro ouvre la fiche, par l'adresse
        expect(ligne(7).find('a').attributes('href')).toBe('/modeles-fraude?modele=7');
        // Sur téléphone : une carte par modèle, dans le même ordre
        expect(page.findAll('#registre-modeles ul > li .carte-titre').map((t) => t.text())).toEqual(['Modèle n° 9', 'Modèle n° 8', 'Modèle n° 7', 'Modèle n° 4']);

        await choisir('type-modeles', 'SUPERVISE');
        expect(numerosAffiches()).toEqual(['8']);
        await choisir('type-modeles', 'TOUS');
        await choisir('statut-modeles', 'CANDIDAT');
        expect(numerosAffiches()).toEqual(['9']);
        expect(page.find('#registre-modeles').text()).toContain('1 modèle');
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(1);
    });

    it('auteurs : nom du compte, ou « compte n° 9 »', async () => {
        await ouvrir();
        expect(cellule(7, 4)).toBe('essai.admin');
        expect(cellule(9, 4)).toBe('essai.admin2');
        expect(cellule(8, 4)).toBe('compte n° 9');

        // Sans la liste des comptes, le numéro suffit : pas d'alarme pour autant
        fermer();
        await ouvrir({ 'GET /utilisateurs': { statut: 500, donnees: { erreur: 'Erreur interne du serveur' } } });
        expect(cellule(7, 4)).toBe('compte n° 1');
        expect(cellule(9, 4)).toBe('compte n° 2');
        expect(page.text()).not.toContain('Erreur interne du serveur');
    });

    it('service arrêté : message du serveur, Réessayer, réglages du serveur, boutons grisés', async () => {
        await ouvrir({ 'GET /fraude/ml/sante': ARRETE, 'GET /fraude/ml/modeles': ARRETE });
        // Le même refus pour la santé et le registre : un seul message
        expect(messageAvecReessayer().text().split(MESSAGE_ARRET)).toHaveLength(2);
        expect(valeurTuile('Service d’apprentissage')).toBe('Injoignable');
        expect(tuile('Service d’apprentissage').find('.statut-critique').exists()).toBe(true);
        for (const libelle of ['Détecteur d’anomalies actif', 'Modèle supervisé actif', 'À approuver']) {
            expect(valeurTuile(libelle)).toBe('—');
            expect(tuile(libelle).text()).toContain('Non lu');
        }
        // Les réglages du serveur restent lisibles ; ceux du service ne sont pas lus
        expect(reglage('Modèle employé')).toBe('Oui');
        expect(reglage('Adresse du service')).toBe('http://127.0.0.1:8011');
        expect(reglage('Quatre yeux exigés')).toBe('non lu');
        expect(reglage('Clé de service exigée')).toBe('non lu');
        expect(reglage('Versions du service')).toBe('non lues');
        expect(bouton('Entraîner un modèle').attributes('disabled')).toBeDefined();

        // Le service relancé : « Réessayer » relit tout
        appels = fauxServeur(REPONSES());
        await bouton('Réessayer').trigger('click');
        await flushPromises();
        expect(appels.map((a) => a.cle).sort()).toEqual(TOUT_RELU);
        expect(valeurTuile('Service d’apprentissage')).toBe('En service');
        expect(messageAvecReessayer()).toBeUndefined();
        expect(bouton('Entraîner un modèle').attributes('disabled')).toBeUndefined();
    });

    it('direct : un évènement met à jour les tuiles et relit le registre', async () => {
        await ouvrir();
        expect(Object.keys(direct.ouverts.at(-1).sujets).sort()).toEqual(['/topic/fraude/connexion-ml', '/topic/fraude/modeles']);

        // Le second administrateur active le n° 9, qui remplace le n° 7
        registre = REGISTRE().map((m) => (m.idModele === 9 ? { ...m, statut: 'ACTIF', dateActivation: '2026-12-09T10:00:00', approuvePar: 1 } : m.idModele === 7 ? { ...m, statut: 'RETIRE', dateRetrait: '2026-12-09T10:00:00', retirePar: 1 } : m));
        await evenement({ evenement: 'ACTIVATION', idModele: 9, typeModele: 'ANOMALIE', statut: 'ACTIF', message: null, date: '2026-12-09T10:00:00', modelesActifs: [{ idModele: 9, typeModele: 'ANOMALIE' }] });
        expect(valeurTuile('Détecteur d’anomalies actif')).toBe('Modèle n° 9');
        expect(tuile('Détecteur d’anomalies actif').text()).toContain('actif depuis le 09/12/2026');
        expect(valeurTuile('À approuver')).toBe('0');
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(2);
        expect(cellule(9, 2)).toBe('Actif');
        expect(cellule(7, 2)).toBe('Retiré');

        // La liaison arrive aussi en direct
        direct.ouverts.at(-1).sujets['/topic/fraude/connexion-ml']({ type: 'connexion', reprises: 0, connexion: { ...LIAISON, etat: 'COUPEE', motif: 'Service arrêté' } });
        await flushPromises();
        expect(valeurTuile('Liaison en direct')).toBe('Coupée');
    });

    it('entraînement lancé ailleurs : annoncé', async () => {
        await ouvrir();
        await evenement({ evenement: 'ENTRAINEMENT_DEMARRE', idModele: null, typeModele: 'ANOMALIE', statut: null, message: null, date: '2026-12-09T10:00:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).toContain('Un entraînement est en cours : détecteur d’anomalies');
        // Pas encore de modèle : le registre n'est pas relu
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(1);

        registre = [...REGISTRE(), modele(10, 'ANOMALIE', 'CANDIDAT', { dateCreation: '2026-12-09T10:01:00', entrainePar: 2 })];
        await evenement({ evenement: 'ENTRAINEMENT_TERMINE', idModele: 10, typeModele: 'ANOMALIE', statut: 'CANDIDAT', message: null, date: '2026-12-09T10:01:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).not.toContain('Un entraînement est en cours');
        expect(numerosAffiches()[0]).toBe('10');
        expect(valeurTuile('À approuver')).toBe('2');

        // Un échec retire aussi l'annonce
        await evenement({ evenement: 'ENTRAINEMENT_DEMARRE', idModele: null, typeModele: 'SUPERVISE', statut: null, message: null, date: '2026-12-09T10:05:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).toContain('Un entraînement est en cours : modèle supervisé');
        await evenement({
            evenement: 'ENTRAINEMENT_ECHOUE',
            idModele: null,
            typeModele: 'SUPERVISE',
            statut: null,
            message: 'Il faut au moins 30 alertes classées « Confirmée ».',
            date: '2026-12-09T10:05:01',
            modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }]
        });
        expect(page.text()).not.toContain('Un entraînement est en cours');
    });

    it('reprise après coupure : tout est relu', async () => {
        await ouvrir();
        const connexion = direct.ouverts.at(-1);
        connexion.options.surOuverture();
        await flushPromises();
        // La première ouverture ne relit rien : la page vient d'être chargée
        expect(appelsA('GET /fraude/ml/sante')).toHaveLength(1);
        connexion.options.surFermeture({ prochainEssai: 1000, raison: '' });
        connexion.options.surOuverture();
        await flushPromises();
        for (const cle of TOUT_RELU) {
            expect(appelsA(cle)).toHaveLength(2);
        }
    });

    it('après une coupure du direct, l’annonce d’un entraînement disparaît : sa fin a pu se perdre', async () => {
        await ouvrir();
        const connexion = direct.ouverts.at(-1);
        connexion.options.surOuverture();
        await evenement({ evenement: 'ENTRAINEMENT_DEMARRE', idModele: null, typeModele: 'ANOMALIE', statut: null, message: null, date: '2026-12-09T10:00:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).toContain('Un entraînement est en cours : détecteur d’anomalies');
        // ENTRAINEMENT_TERMINE est passé pendant la coupure : il ne sera pas rejoué
        connexion.options.surFermeture({ prochainEssai: 1000, raison: '' });
        connexion.options.surOuverture();
        await flushPromises();
        expect(page.text()).not.toContain('Un entraînement est en cours');
    });

    it('état du service à sa reconnexion (ETAT) : l’annonce d’un entraînement disparaît et le registre est relu', async () => {
        await ouvrir();
        await evenement({ evenement: 'ENTRAINEMENT_DEMARRE', idModele: null, typeModele: 'ANOMALIE', statut: null, message: null, date: '2026-12-09T10:00:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).toContain('Un entraînement est en cours : détecteur d’anomalies');
        // Le service a redémarré, ou la liaison est revenue : ce qui s'est passé entre-temps n'a pas été annoncé
        registre = [...REGISTRE(), modele(10, 'ANOMALIE', 'CANDIDAT', { dateCreation: '2026-12-09T10:01:00', entrainePar: 2 })];
        await evenement({ evenement: 'ETAT', idModele: null, typeModele: null, statut: null, message: null, date: '2026-12-09T10:03:00', modelesActifs: [{ idModele: 7, typeModele: 'ANOMALIE' }] });
        expect(page.text()).not.toContain('Un entraînement est en cours');
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(2);
        expect(numerosAffiches()[0]).toBe('10');
    });

    it('fiche d’un détecteur : en-tête, mesures, caractéristiques, journal', async () => {
        await ouvrir({}, '/modeles-fraude?modele=12');
        const fiche = page.find('#fiche-modele');
        expect(fiche.find('h2').text()).toBe('Modèle n° 12');
        expect(fiche.text()).toContain('Détecteur d’anomalies');
        expect(fiche.text()).toContain('Candidat');
        expect(fiche.text()).toContain('Entraîné le 09/12/2026 06:32 par essai.admin');
        expect(detail('Algorithme')).toBe('Forêt d’isolement');
        expect(detail('Période d’apprentissage')).toBe('du 09/12/2025 au 05/12/2026');
        expect(detail('Exemples')).toBe('314 opérations');
        expect(detail('Seuil moyen')).toBe('0,98');
        expect(detail('Seuil élevé')).toBe('0,995');
        expect(detail('Opérations apprises')).toBe('314');
        expect(detail('Part signalée au niveau moyen')).toBe(pourcent(0.02));
        expect(detail('Fraudes confirmées retrouvées')).toBe('3 sur 4');
        expect(rangees('#caracteristiques-modele')).toEqual([
            ['Taille du montant (échelle logarithmique)', '5,523'],
            ['Heure inhabituelle pour ce client (0 = habituelle, 1 = jamais vue)', '0']
        ]);
        expect(rangees('#journal-modele')).toEqual([['09/12/2026 06:32', 'Entraînement', 'essai.admin', '—']]);
        // Ni activation ni retrait encore
        expect(detail('Activé le')).toBeUndefined();
        expect(detail('Retiré le')).toBeUndefined();
        // Versions et empreinte, repliées
        const replie = fiche.find('details');
        expect(replie.attributes('open')).toBeUndefined();
        expect(replie.text()).toContain('f38978c0ed7f00b80d68a67f140eaa1600eae9c3be6674e4fd550fb5dfe1081d');
        expect(replie.text()).toContain('python 3.14.6');
        // La liste reste derrière la fiche, cachée
        expect(page.find('#registre-modeles').isVisible()).toBe(false);
    });

    it('fiche d’un supervisé : PR-AUC et hasard, quatre cas, seuil élevé « aucun »', async () => {
        await ouvrir({}, '/modeles-fraude?modele=13');
        expect(detail('Algorithme')).toBe('Gradient boosting');
        expect(detail('Exemples')).toMatch(/^1\s200 opérations, 40 fraudes$/);
        expect(detail('Seuil moyen')).toBe('0,3');
        expect(detail('Seuil élevé')).toBe('aucun');
        expect(detail('Précision moyenne (PR-AUC)')).toBe('0,812 (hasard : 0,05)');
        expect(detail('Maturité')).toBe('30 jours');
        expect(rangees('#quatre-cas')).toEqual([
            ['Fraudes signalées', '16'],
            ['Fausses alertes', '24'],
            ['Fraudes manquées', '4'],
            ['Opérations normales laissées', '356']
        ]);
        // L'activation : quand, par qui, avec quel commentaire
        expect(detail('Activé le')).toBe('02/12/2026 08:30 par essai.admin2');
        expect(detail('Commentaire d’activation')).toBe('Validé en comité des risques');
        expect(rangees('#journal-modele')[1]).toEqual(['02/12/2026 08:30', 'Activation', 'essai.admin2', 'Validé en comité des risques']);
        // Aucune caractéristique transmise : pas de cadre vide
        expect(page.find('#caracteristiques-modele').exists()).toBe(false);
    });

    it('ce qui bloque et les avertissements, tels quels', async () => {
        const BLOQUANT = ['La précision moyenne (0,061) est à peine meilleure que le hasard (0,05) : le modèle ne distingue pas les fraudes.'];
        const AVERTISSEMENTS = ['Seulement 314 opérations : le profil « normal » reste approximatif (1 000 et plus recommandées).', 'Sur la période récente, 6,3 % des opérations seraient signalées au lieu de 2,0 %.'];
        fiches[12] = { ...ficheDetecteur(), metriques: { ...ficheDetecteur().metriques, bloquant: BLOQUANT, avertissements: AVERTISSEMENTS } };
        await ouvrir({}, '/modeles-fraude?modele=12');
        expect(page.find('#bloquant-modele h3').text()).toBe('Ce qui bloque l’activation');
        expect(page.findAll('#bloquant-modele li').map((li) => li.text())).toEqual(BLOQUANT);
        expect(page.find('#avertissements-modele h3').text()).toBe('Avertissements');
        expect(page.findAll('#avertissements-modele li').map((li) => li.text())).toEqual(AVERTISSEMENTS);
        expect(bouton('Activer').attributes('disabled')).toBeDefined();
        expect(ecran.find('#raison-actions').text()).toBe('Activation impossible : voyez ce qui la bloque dans la fiche.');

        // Rien à signaler : pas de cadre vide
        fermer();
        fiches[12] = ficheDetecteur();
        await ouvrir({}, '/modeles-fraude?modele=12');
        expect(page.find('#bloquant-modele').exists()).toBe(false);
        expect(page.find('#avertissements-modele').exists()).toBe(false);
    });

    it('mesure absente « — », mesure inconnue avec son nom', async () => {
        await ouvrir({}, '/modeles-fraude?modele=13');
        expect(detail('Fraudes retrouvées au seuil élevé')).toBe('—');
        expect(detail('Alertes justes au seuil élevé')).toBe('—');
        expect(detail('nouvelleMesure')).toBe('7');
    });

    it('boutons selon le statut : actif, candidat, retiré, rejeté', async () => {
        await ouvrir({}, '/modeles-fraude?modele=13');
        expect(actions()).toEqual(['Retirer']);

        await aller('/modeles-fraude?modele=16');
        expect(actions()).toEqual(['Activer', 'Rejeter']);
        expect(bouton('Activer').attributes('disabled')).toBeUndefined();
        expect(bouton('Rejeter').attributes('disabled')).toBeUndefined();

        await aller('/modeles-fraude?modele=14');
        expect(actions()).toEqual(['Activer']);
        expect(detail('Retiré le')).toBe('08/12/2026 17:00 par essai.admin2');
        expect(detail('Motif du retrait')).toBe('Trop de fausses alertes');

        await aller('/modeles-fraude?modele=15');
        expect(actions()).toEqual([]);
        expect(detail('Rejeté le')).toBe('08/12/2026 17:05 par essai.admin2');
        expect(detail('Motif du rejet')).toBe('Doublon du n° 14');

        // Service arrêté : tout est grisé, avec la raison
        fermer();
        await ouvrir({ 'GET /fraude/ml/sante': ARRETE }, '/modeles-fraude?modele=16');
        expect(bouton('Activer').attributes('disabled')).toBeDefined();
        expect(bouton('Rejeter').attributes('disabled')).toBeDefined();
        expect(bouton('Rejeter').attributes('aria-describedby')).toBe('raison-actions');
        expect(ecran.find('#raison-actions').text()).toBe('Le service d’apprentissage ne répond pas : ces actions attendent son retour.');
    });

    it('quatre yeux : Activer grisé avec sa raison pour qui l’a entraîné', async () => {
        await ouvrir({}, '/modeles-fraude?modele=12');
        expect(bouton('Activer').attributes('disabled')).toBeDefined();
        expect(bouton('Activer').attributes('aria-describedby')).toBe('raison-actions');
        expect(ecran.find('#raison-actions').text()).toBe('Un autre administrateur doit l’activer : vous avez entraîné ce modèle.');
        // Rejeter son propre candidat reste permis
        expect(bouton('Rejeter').attributes('disabled')).toBeUndefined();

        // Le service n'exige pas les quatre yeux : l'auteur peut activer
        fermer();
        await ouvrir({ 'GET /fraude/ml/sante': { donnees: { ...SANTE(), quatreYeux: false } } }, '/modeles-fraude?modele=12');
        expect(bouton('Activer').attributes('disabled')).toBeUndefined();
        expect(ecran.find('#raison-actions').exists()).toBe(false);
    });

    it('activé ailleurs pendant la lecture : la fiche se relit', async () => {
        await ouvrir({}, '/modeles-fraude?modele=16');
        expect(actions()).toEqual(['Activer', 'Rejeter']);
        fiches[16] = { ...fiches[16], statut: 'ACTIF', dateActivation: '2026-12-09T10:00:00', approuvePar: 1 };
        await evenement({ evenement: 'ACTIVATION', idModele: 16, typeModele: 'ANOMALIE', statut: 'ACTIF', message: null, date: '2026-12-09T10:00:00', modelesActifs: [{ idModele: 16, typeModele: 'ANOMALIE' }] });
        expect(appelsA('GET /fraude/ml/modeles/16')).toHaveLength(2);
        expect(actions()).toEqual(['Retirer']);
        expect(detail('Activé le')).toBe('09/12/2026 10:00 par essai.admin');
    });

    it('modèle inconnu : le message et le retour à la liste', async () => {
        await ouvrir({ 'GET /fraude/ml/modeles/99': { statut: 404, donnees: { erreur: 'Modèle n°99 introuvable' } } }, '/modeles-fraude?modele=99');
        expect(page.find('#fiche-modele').text()).toContain('Ce modèle n’existe pas, ou plus.');
        await bouton('Retour à la liste').trigger('click');
        await flushPromises();
        expect(router.currentRoute.value.query.modele).toBeUndefined();
        expect(page.find('#fiche-modele').exists()).toBe(false);
        expect(page.find('#registre-modeles').isVisible()).toBe(true);
    });

    it('entraîne un détecteur : champs vides non envoyés, délai de 320 secondes, la fiche du candidat s’ouvre', async () => {
        await ouvrir({ 'POST /fraude/ml/entrainer': { statut: 201, donnees: ficheDetecteur() } });
        await cliquer('Entraîner un modèle');
        expect(dialogue('Entraîner un modèle').text()).toContain('n’a pas besoin de fraudes confirmées');
        await choisirType('ANOMALIE');
        await cliquer('Lancer l’entraînement');
        expect(appelsA('POST /fraude/ml/entrainer')).toEqual([expect.objectContaining({ corps: { typeModele: 'ANOMALIE' }, delai: 320_000 })]);
        expect(dialogue('Entraîner un modèle')).toBeUndefined();
        expect(router.currentRoute.value.query.modele).toBe('12');
        expect(page.find('#fiche-modele h2').text()).toBe('Modèle n° 12');
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(2);
    });

    it('entraîne un supervisé sur 730 jours, maturité 0', async () => {
        await ouvrir({ 'POST /fraude/ml/entrainer': { statut: 201, donnees: ficheSupervise() } });
        await cliquer('Entraîner un modèle');
        // La maturité ne concerne que le supervisé
        expect(ecran.find('#maturite-jours').exists()).toBe(false);
        await choisirType('SUPERVISE');
        expect(ecran.find('#maturite-jours').exists()).toBe(true);
        await saisirNombre('jours-historique', 730);
        await saisirNombre('maturite-jours', 0);
        await cliquer('Lancer l’entraînement');
        expect(appelsA('POST /fraude/ml/entrainer').map((a) => a.corps)).toEqual([{ typeModele: 'SUPERVISE', joursHistorique: 730, maturiteJours: 0 }]);
        expect(router.currentRoute.value.query.modele).toBe('13');
    });

    it('bornes : 29 jours refusés sans rien envoyer', async () => {
        await ouvrir();
        await cliquer('Entraîner un modèle');
        await cliquer('Lancer l’entraînement');
        expect(dialogue('Entraîner un modèle').text()).toContain('Choisissez le type de modèle.');
        await choisirType('ANOMALIE');
        await saisirNombre('jours-historique', 29);
        await cliquer('Lancer l’entraînement');
        expect(dialogue('Entraîner un modèle').find('#jours-historique-erreur').text()).toBe('Entre 30 et 3650 jours, en nombre entier.');
        expect(appelsA('POST /fraude/ml/entrainer')).toHaveLength(0);
    });

    it('données insuffisantes : le message du service dans la fenêtre', async () => {
        const MANQUE = 'Il faut au moins 30 alertes classées « Confirmée » pour entraîner le modèle supervisé ; il y en a 0. En attendant, utilise le détecteur d’anomalies.';
        await ouvrir({ 'POST /fraude/ml/entrainer': { statut: 422, donnees: { erreur: MANQUE } } });
        await cliquer('Entraîner un modèle');
        await choisirType('SUPERVISE');
        await cliquer('Lancer l’entraînement');
        expect(dialogue('Entraîner un modèle').text()).toContain(MANQUE);
        expect(router.currentRoute.value.query.modele).toBeUndefined();
    });

    it('pendant l’entraînement, la fenêtre ne se ferme pas', async () => {
        let finir;
        await ouvrir({ 'POST /fraude/ml/entrainer': () => new Promise((resolve) => (finir = () => resolve({ statut: 201, donnees: ficheDetecteur() }))) });
        await cliquer('Entraîner un modèle');
        // Avant l'envoi, la fenêtre se ferme comme les autres
        expect(dialogue('Entraîner un modèle').find('.p-dialog-close-button').exists()).toBe(true);
        await choisirType('ANOMALIE');
        await cliquer('Lancer l’entraînement');
        const fenetre = dialogue('Entraîner un modèle');
        expect(fenetre.text()).toContain('Entraînement en cours…');
        expect(fenetre.find('.p-dialog-close-button').exists()).toBe(false);
        expect(bouton('Annuler').attributes('disabled')).toBeDefined();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
        await flushPromises();
        expect(dialogue('Entraîner un modèle')).toBeDefined();

        finir();
        await flushPromises();
        expect(dialogue('Entraîner un modèle')).toBeUndefined();
        expect(router.currentRoute.value.query.modele).toBe('12');
    });

    it('active avec un commentaire, annonce le remplacement et le mode', async () => {
        await ouvrir({ 'POST /fraude/ml/modeles/16/activer': activation(16), 'POST /fraude/ml/modeles/14/activer': activation(14) }, '/modeles-fraude?modele=16');
        await cliquer('Activer');
        const fenetre = dialogue('Activer le modèle');
        expect(fenetre.text()).toContain('Le modèle n° 7, actif depuis le 02/12/2026, sera remplacé.');
        expect(fenetre.text()).toContain('En observation, il notera sans décider.');
        expect(fenetre.find('#commentaire-activation').attributes('maxlength')).toBe('1000');
        await fenetre.find('#commentaire-activation').setValue('  Validé en comité des risques  ');
        await cliquer('Confirmer l’activation');
        expect(appelsA('POST /fraude/ml/modeles/16/activer').map((a) => a.corps)).toEqual([{ commentaire: 'Validé en comité des risques' }]);
        expect(dialogue('Activer le modèle')).toBeUndefined();
        expect(actions()).toEqual(['Retirer']);
        // La page se relit : tuiles et registre
        expect(appelsA('GET /fraude/ml/sante')).toHaveLength(2);
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(2);

        // Sans commentaire : un corps vide
        await aller('/modeles-fraude?modele=14');
        await cliquer('Activer');
        await cliquer('Confirmer l’activation');
        expect(appelsA('POST /fraude/ml/modeles/14/activer').map((a) => a.corps)).toEqual([{}]);
    });

    it('activation : le mode décision, les règles seules, et sans modèle à remplacer', async () => {
        // Un candidat supervisé, entraîné par l'autre administrateur ; aucun supervisé n'est actif
        fiches[13] = { ...ficheSupervise(), statut: 'CANDIDAT', entrainePar: 2, dateActivation: null, approuvePar: null, commentaireActivation: null };
        await ouvrir({ 'GET /fraude/ml/configuration': { donnees: { ...CONFIGURATION, mode: 'DECISION' } } }, '/modeles-fraude?modele=13');
        await cliquer('Activer');
        let fenetre = dialogue('Activer le modèle');
        expect(fenetre.text()).toContain('En décision, ses notes pourront déclencher des alertes dès maintenant.');
        expect(fenetre.text()).toContain('Aucun modèle supervisé n’est actif : il sera le premier.');
        expect(fenetre.text()).not.toContain('sera remplacé');

        // La banque n'emploie pas le modèle : il ne notera rien
        fermer();
        await ouvrir({ 'GET /fraude/ml/configuration': { donnees: { ...CONFIGURATION, active: false } } }, '/modeles-fraude?modele=13');
        await cliquer('Activer');
        fenetre = dialogue('Activer le modèle');
        expect(fenetre.text()).toContain('La banque n’emploie pas le modèle (règles seules) : il ne notera rien tant que ce réglage ne change pas.');
    });

    it('refus 409 : le message et ses problèmes', async () => {
        const QUATRE_YEUX = 'Principe des quatre yeux : la personne qui a entraîné le modèle ne peut pas l’approuver elle-même. Demande à un autre utilisateur de l’activer.';
        await ouvrir({ 'POST /fraude/ml/modeles/16/activer': { statut: 409, donnees: { erreur: 'Activation refusée', problemes: [QUATRE_YEUX] } } }, '/modeles-fraude?modele=16');
        await cliquer('Activer');
        await cliquer('Confirmer l’activation');
        const fenetre = dialogue('Activer le modèle');
        expect(fenetre.text()).toContain('Activation refusée');
        expect(fenetre.findAll('.problemes li').map((li) => li.text())).toEqual([QUATRE_YEUX]);
    });

    it('santé illisible : Activer grisé pour son auteur', async () => {
        await ouvrir({ 'GET /fraude/ml/sante': { statut: 500, donnees: { erreur: 'Erreur interne du serveur' } } }, '/modeles-fraude?modele=12');
        // Quatre yeux inconnus : comptés comme exigés
        expect(bouton('Activer').attributes('disabled')).toBeDefined();
        expect(ecran.find('#raison-actions').text()).toBe('Un autre administrateur doit l’activer : vous avez entraîné ce modèle.');
        // Le service répond (le registre se lit) : un autre administrateur peut activer
        await aller('/modeles-fraude?modele=16');
        expect(bouton('Activer').attributes('disabled')).toBeUndefined();
    });

    it('retire avec un motif obligatoire ; rejette un candidat', async () => {
        await ouvrir({ 'POST /fraude/ml/modeles/13/retirer': retrait(13, 'RETIRE'), 'POST /fraude/ml/modeles/16/retirer': retrait(16, 'REJETE') }, '/modeles-fraude?modele=13');
        await cliquer('Retirer');
        let fenetre = dialogue('Retirer le modèle');
        expect(fenetre.text()).toContain('il pourra être réactivé');
        expect(fenetre.find('#motif-retrait').attributes('maxlength')).toBe('1000');
        await fenetre.find('#motif-retrait').setValue('ab');
        await cliquer('Confirmer le retrait');
        expect(fenetre.find('#motif-retrait-erreur').text()).toBe('Le motif est obligatoire : 3 caractères au moins.');
        expect(appelsA('POST /fraude/ml/modeles/13/retirer')).toHaveLength(0);
        await fenetre.find('#motif-retrait').setValue('  Trop de fausses alertes  ');
        await cliquer('Confirmer le retrait');
        expect(appelsA('POST /fraude/ml/modeles/13/retirer').map((a) => a.corps)).toEqual([{ motif: 'Trop de fausses alertes' }]);
        expect(dialogue('Retirer le modèle')).toBeUndefined();
        expect(detail('Motif du retrait')).toBe('Trop de fausses alertes');
        expect(actions()).toEqual(['Activer']);
        expect(appelsA('GET /fraude/ml/modeles')).toHaveLength(2);

        // Un candidat se rejette, définitivement
        await aller('/modeles-fraude?modele=16');
        await cliquer('Rejeter');
        fenetre = dialogue('Rejeter le modèle');
        expect(fenetre.text()).toContain('définitif');
        await fenetre.find('#motif-retrait').setValue('Doublon du n° 12');
        await cliquer('Confirmer le rejet');
        expect(appelsA('POST /fraude/ml/modeles/16/retirer').map((a) => a.corps)).toEqual([{ motif: 'Doublon du n° 12' }]);
        expect(actions()).toEqual([]);
        expect(detail('Motif du rejet')).toBe('Doublon du n° 12');
    });

    it('surveillance : 30 jours au départ, puis 7 : nouvel appel', async () => {
        await ouvrir();
        expect(appelsA('GET /fraude/ml/surveillance').map((a) => a.params)).toEqual([{ jours: 30 }]);
        await choisirPeriode(7);
        expect(appelsA('GET /fraude/ml/surveillance').map((a) => a.params)).toEqual([{ jours: 30 }, { jours: 7 }]);
    });

    it('surveillance : indice de stabilité et sa lecture', async () => {
        surveillance = [
            suivi(7, 'ANOMALIE', { nbOperationsNotees: 640, indiceStabilite: 0.0432, interpretation: 'Stable', tauxAlerteObserve: 0.025 }),
            suivi(13, 'SUPERVISE', { nbOperationsNotees: 220, indiceStabilite: 0.18, interpretation: 'Dérive modérée : à surveiller', tauxAlerteObserve: 0.08, tauxAlerteAttendu: 0.063 })
        ];
        await ouvrir();
        expect(carteSuivi(7).find('h3').text()).toBe('Détecteur d’anomalies · modèle n° 7');
        expect(carteSuivi(7).text()).toContain('actif depuis le 02/12/2026');
        expect(valeurSuivi(7, 'Opérations notées')).toBe('640');
        expect(valeurSuivi(7, 'Indice de stabilité')).toBe('0,043');
        expect(carteSuivi(7).find('.statut-bon').text()).toBe('Stable');
        expect(valeurSuivi(7, 'Part d’alertes observée')).toBe(pourcent(0.025));
        expect(valeurSuivi(7, 'Part d’alertes attendue')).toBe(pourcent(0.02));
        expect(carteSuivi(13).find('.statut-attention').text()).toBe('Dérive modérée : à surveiller');

        surveillance = [suivi(7, 'ANOMALIE', { nbOperationsNotees: 700, indiceStabilite: 0.31, interpretation: 'Dérive importante : réentraîner le modèle', tauxAlerteObserve: 0.09 })];
        await choisirPeriode(90);
        expect(carteSuivi(7).find('.statut-critique').text()).toBe('Dérive importante : réentraîner le modèle');
        expect(carteSuivi(13)).toBeUndefined();
    });

    it('surveillance : moins de 50 opérations notées, la phrase du service', async () => {
        await ouvrir();
        expect(carteSuivi(7).text()).toContain("Pas assez d'opérations notées sur 30 jours (minimum 50)");
        expect(valeurSuivi(7, 'Opérations notées')).toBe('12');
        expect(valeurSuivi(7, 'Indice de stabilité')).toBe('—');
        expect(valeurSuivi(7, 'Part d’alertes observée')).toBe('—');
        expect(valeurSuivi(7, 'Part d’alertes attendue')).toBe(pourcent(0.02));
    });

    it('surveillance : aucun modèle actif, rien à surveiller', async () => {
        surveillance = [];
        await ouvrir();
        expect(page.find('#surveillance-modeles').text()).toContain('Aucun modèle actif : rien à surveiller.');
    });

    it('surveillance en production : fraudes confirmées, fausses alertes, part d’alertes justes', async () => {
        surveillance = [suivi(7, 'ANOMALIE', { performanceProduction: { confirmees: 3, fauxPositifs: 1, precisionObservee: 0.75 } }), suivi(13, 'SUPERVISE', { performanceProduction: { confirmees: 0, fauxPositifs: 0, precisionObservee: null } })];
        await ouvrir();
        expect(valeurSuivi(7, 'Fraudes confirmées')).toBe('3');
        expect(valeurSuivi(7, 'Fausses alertes')).toBe('1');
        expect(valeurSuivi(7, 'Part d’alertes justes')).toBe(pourcent(0.75));
        expect(valeurSuivi(13, 'Fraudes confirmées')).toBe('0');
        expect(valeurSuivi(13, 'Part d’alertes justes')).toBe('—');
    });

    it('surveillance, service arrêté : le message et Réessayer', async () => {
        await ouvrir({ 'GET /fraude/ml/surveillance': ARRETE });
        const cadre = page.find('#surveillance-modeles');
        expect(cadre.text()).toContain(MESSAGE_ARRET);
        appels = fauxServeur(REPONSES());
        await cadre
            .findAll('button')
            .find((b) => b.text() === 'Réessayer')
            .trigger('click');
        await flushPromises();
        expect(appelsA('GET /fraude/ml/surveillance')).toHaveLength(1);
        expect(cadre.text()).not.toContain(MESSAGE_ARRET);
        expect(valeurSuivi(7, 'Opérations notées')).toBe('12');
    });

    it('surveillance : relue à chaque annonce du direct', async () => {
        await ouvrir();
        await evenement({ evenement: 'RETRAIT', idModele: 7, typeModele: 'ANOMALIE', statut: 'RETIRE', message: null, date: '2026-12-09T10:00:00', modelesActifs: [] });
        expect(appelsA('GET /fraude/ml/surveillance')).toHaveLength(2);
    });
});
