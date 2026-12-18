import { fauxServeur, jeton, profilClient } from '@/essais/fauxServeur';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, session, terminer } from '@/service/session';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';
import Tooltip from 'primevue/tooltip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import MesDocuments from './MesDocuments.vue';

// Un document tel que le serveur le rend au client (DocumentDTO.pourClient) : sans la lecture automatique
const document_ = (idDocument, statutVerification, autres = {}) => ({
    idDocument,
    idClient: 7,
    nomClient: 'Client Essai',
    idPret: null,
    typeDocument: 'Pièce d’identité',
    nomFichier: `piece-${idDocument}.png`,
    dateUpload: '2026-12-04',
    statutVerification,
    scoreConfiance: null,
    champsConnus: {},
    champsInconnus: {},
    dateVerification: null,
    idUtilisateurVerificateur: null,
    motifRejet: null,
    texte: null,
    ...autres
});
// Comme le serveur : le plus récent d'abord
const LISTE = [
    document_(42, 'EN_ATTENTE', { idPret: 3, typeDocument: 'Bulletin de salaire', nomFichier: 'bulletin.pdf', dateUpload: '2026-12-08' }),
    document_(41, 'ECHEC_LECTURE', { nomFichier: 'photo-floue.jpg', dateUpload: '2026-12-06' }),
    document_(40, 'REJETE', { typeDocument: 'Justificatif de domicile', nomFichier: 'facture.png', dateVerification: '2026-12-05T10:20:00', motifRejet: 'Document de plus de trois mois' }),
    document_(39, 'VALIDE', { dateVerification: '2026-12-02T09:30:00' })
];
const PRETS = [
    { idPret: 9, numeroPret: 'PRT-2026-000009', nomProduit: 'Crédit conso', statut: 'ACTIF' },
    { idPret: 3, numeroPret: 'PRT-2025-000003', nomProduit: 'Microcrédit PME', statut: 'REMBOURSE' }
];
// La réponse du dépôt contient la lecture automatique : le site ne la montre pas au client
const ENREGISTRE = { idDocument: 43, nomFichier: 'carte.png', typeDocument: 'Pièce d’identité', statutVerification: 'EN_ATTENTE', dateUpload: '2026-12-10', scoreConfiance: 93, champsConnus: { nom: 'MBALLA' }, champsInconnus: {}, erreurs: [] };
const IMAGE = () => ({ donnees: new Blob(['png'], { type: 'image/png' }) });

const ecran = new DOMWrapper(document.body);
// \s couvre aussi les espaces insécables des montants et des dates
const simple = (texte) => texte.replace(/\s+/g, ' ');
let page;
let appels;
let routeur;

async function ouvrir(adresse = '/mes-documents', reponses = {}) {
    appels = fauxServeur({
        'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }),
        'GET /moi': { donnees: profilClient() },
        'GET /documents': { donnees: LISTE },
        'GET /prets': { donnees: PRETS, entetes: { 'x-total-count': '2' } },
        'GET /documents/40': { donnees: LISTE[2] },
        'GET /documents/40/fichier': IMAGE,
        'GET /documents/42': { donnees: LISTE[0] },
        'GET /documents/42/fichier': () => ({ donnees: new Blob(['%PDF'], { type: 'application/pdf' }) }),
        ...reponses
    });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
    const vide = { render: () => null };
    routeur = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mes-documents', name: 'mesDocuments', component: MesDocuments },
            { path: '/mes-prets', name: 'mesPrets', component: vide },
            { path: '/mon-espace', name: 'espace', component: vide }
        ]
    });
    await routeur.push(adresse);
    page = mount(MesDocuments, { global: { plugins: [PrimeVue, ToastService, routeur], directives: { tooltip: Tooltip } }, attachTo: document.body });
    await flushPromises();
}

const appelsA = (cle) => appels.filter((a) => a.cle === cle);
const bouton = (texte) => ecran.findAll('button').find((b) => b.text() === texte || b.attributes('aria-label') === texte);
const carte = (idDocument) => page.find(`#liste-mes-documents a[href="/mes-documents?document=${idDocument}"]`);
const erreurSous = (id) => ecran.find(`#${id}-erreur`);
const fiche = () => simple(page.find('#mon-document').text());

async function cliquer(texte) {
    await bouton(texte).trigger('click');
    await flushPromises();
}

function fichier(nom, taille = 1000) {
    const f = new File(['contenu'], nom);
    Object.defineProperty(f, 'size', { value: taille });
    return f;
}

async function choisirFichier(f) {
    const champ = ecran.find('#fichier-depot-client');
    Object.defineProperty(champ.element, 'files', { value: [f], configurable: true });
    await champ.trigger('change');
    await flushPromises();
}

async function choisirPret(idPret) {
    page.findAllComponents({ name: 'Select' })
        .find((s) => s.props('labelId') === 'pret-depot-client')
        .vm.$emit('update:modelValue', idPret);
    await flushPromises();
}

async function deposer() {
    await ecran.find('#formulaire-depot-client').trigger('submit');
    await flushPromises();
}

describe('mes documents', () => {
    beforeEach(() => {
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
        URL.createObjectURL = vi.fn(() => 'blob:apercu');
        URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => {
        page.unmount();
        deconnecter();
        document.body.innerHTML = '';
    });

    it('liste ses documents, le motif d’un rejet, le conseil pour un illisible', async () => {
        await ouvrir();
        expect(appelsA('GET /documents')).toHaveLength(1);
        // Le serveur ne rend que les documents du client connecté : aucun paramètre n'est envoyé
        expect(appelsA('GET /documents')[0].params).toBeUndefined();
        // Dans l'ordre du serveur, le plus récent d'abord
        expect(page.findAll('#liste-mes-documents a').map((a) => a.attributes('href'))).toEqual([42, 41, 40, 39].map((id) => `/mes-documents?document=${id}`));
        const recent = simple(carte(42).text());
        for (const attendu of ['Bulletin de salaire', 'bulletin.pdf', 'Déposé le 08/12/2026', 'Prêt n° 3', 'En attente']) {
            expect(recent).toContain(attendu);
        }
        expect(simple(carte(41).text())).toContain('Illisible');
        expect(simple(carte(41).text())).toContain('Le document n’a pas pu être lu : déposez une image plus nette.');
        expect(simple(carte(40).text())).toContain('Rejeté');
        expect(simple(carte(40).text())).toContain('Motif du rejet : Document de plus de trois mois');
        expect(simple(carte(39).text())).toContain('Validé');
        // Le conseil et le motif restent sur leur document
        expect(recent).not.toMatch(/nette|Motif/);
    });

    it('une pièce expirée : « Expirée le … : déposez une pièce à jour »', async () => {
        await ouvrir('/mes-documents', { 'GET /documents': { donnees: [document_(70, 'VALIDE', { typeDocument: 'Pièce d’identité', dateExpiration: '2020-12-31' })] } });
        expect(simple(page.find('#liste-mes-documents').text())).toContain('Expirée le 31/12/2020 : déposez une pièce à jour.');
    });

    it('à faire : un document rejeté avec son motif, une pièce expirée ; un document remplacé n’y est plus', async () => {
        const liste = [
            document_(53, 'EN_ATTENTE', { typeDocument: 'Bulletin de salaire' }),
            document_(52, 'VALIDE', { typeDocument: 'Pièce d’identité', dateExpiration: '2020-12-31' }),
            document_(51, 'REJETE', { typeDocument: 'Justificatif de domicile', motifRejet: 'Document de plus de trois mois' }),
            document_(50, 'REJETE', { typeDocument: 'Bulletin de salaire', motifRejet: 'Illisible' })
        ];
        await ouvrir('/mes-documents', { 'GET /documents': { donnees: liste } });
        const aFaire = simple(page.find('#a-faire').text());
        expect(aFaire).toContain('Justificatif de domicile : rejeté (Document de plus de trois mois), déposez-le à nouveau.');
        expect(aFaire).toContain('Pièce d’identité : expiré le 31/12/2020, déposez une pièce à jour.');
        expect(aFaire).not.toContain('Bulletin de salaire');
    });

    it('à faire : les pièces demandées pour une demande en attente, et « Déposer » sur ce type', async () => {
        await ouvrir('/mes-documents', {
            'GET /documents': { donnees: [document_(39, 'VALIDE')] },
            'GET /demandes-pret': { donnees: [{ idDemande: 12, nomProduit: 'Crédit immobilier', statut: 'EN_ATTENTE' }], entetes: { 'x-total-count': '1' } },
            'GET /demandes-pret/12/pieces': {
                donnees: [
                    { typePiece: 'Pièce d’identité', etat: 'VALIDEE', idDocument: 39, dateExpiration: null },
                    { typePiece: 'Bulletin de salaire', etat: 'MANQUANTE', idDocument: null, dateExpiration: null },
                    { typePiece: 'Titre de propriété', etat: 'EN_VERIFICATION', idDocument: 44, dateExpiration: null }
                ]
            }
        });
        expect(appelsA('GET /demandes-pret')[0].params).toMatchObject({ statut: 'EN_ATTENTE' });
        const aFaire = simple(page.find('#a-faire').text());
        for (const attendu of ['demande de prêt n° 12 · Crédit immobilier', 'Bulletin de salaire', 'Manquante', 'Titre de propriété', 'En vérification']) {
            expect(aFaire).toContain(attendu);
        }
        expect(aFaire).not.toContain('Pièce d’identité');
        expect(bouton('Déposer Titre de propriété')).toBeUndefined();
        await cliquer('Déposer Bulletin de salaire');
        expect(ecran.find('#type-depot-client').element.value).toBe('Bulletin de salaire');
    });

    it('rien à faire : pas de rappel', async () => {
        await ouvrir('/mes-documents', { 'GET /documents': { donnees: [document_(39, 'VALIDE')] } });
        expect(page.find('#a-faire').exists()).toBe(false);
    });

    it('sans document : le message', async () => {
        await ouvrir('/mes-documents', { 'GET /documents': { donnees: [] } });
        expect(simple(page.find('#liste-mes-documents').text())).toContain('Vous n’avez encore déposé aucun document.');
    });

    it('dépôt d’un seul fichier : form-data, délai de lecture, liste relue', async () => {
        let repondre;
        await ouvrir('/mes-documents', {
            'POST /documents/upload': () => new Promise((fin) => (repondre = () => fin({ statut: 201, donnees: ENREGISTRE })))
        });
        await cliquer('Déposer un document');
        // Ses prêts, pour le choix facultatif du prêt concerné
        expect(appelsA('GET /prets')[0].params).toEqual({ taille: 50, tri: 'idPret,desc' });
        await choisirFichier(fichier('carte.png'));
        await ecran.find('#type-depot-client').setValue('Pièce d’identité');
        await choisirPret(3);
        await deposer();

        // La lecture se fait ensuite, en arrière-plan : l'attente n'est que celle de l'envoi
        expect(simple(ecran.text())).toContain('Envoi du document…');
        expect(simple(ecran.text())).not.toContain('lecture du document');
        // Pendant l'attente, « Envoyer » reste occupé et « Annuler » ne ferme rien
        expect(bouton('Envoyer').attributes('disabled')).toBeDefined();
        expect(bouton('Annuler').attributes('disabled')).toBeDefined();
        // Un second envoi pendant l'attente ne part pas
        await deposer();
        expect(appelsA('POST /documents/upload')).toHaveLength(1);
        const [appel] = appelsA('POST /documents/upload');
        expect(appel.corps).toBeInstanceOf(FormData);
        expect(appel.corps.get('file').name).toBe('carte.png');
        expect(appel.corps.get('typeDocument')).toBe('Pièce d’identité');
        expect(appel.corps.get('idPret')).toBe('3');
        // Le serveur prend le client connecté ; pas de champs à trouver
        expect(appel.corps.has('idClient')).toBe(false);
        expect(appel.corps.has('requis')).toBe(false);
        expect(appel.delai).toBe(300_000);

        repondre();
        await flushPromises();
        expect(ecran.find('#formulaire-depot-client').exists()).toBe(false);
        expect(simple(page.text())).toContain('Document reçu : la SCE va le vérifier.');
        expect(appelsA('GET /documents')).toHaveLength(2);
        // La lecture automatique n'est pas montrée
        expect(ecran.text()).not.toContain('MBALLA');
    });

    it('fichier et type obligatoires, extension refusée, rien n’est envoyé', async () => {
        await ouvrir();
        await cliquer('Déposer un document');
        await deposer();
        expect(simple(erreurSous('fichier-depot-client').text())).toContain('Choisissez un fichier.');
        expect(simple(erreurSous('type-depot-client').text())).toContain('Le type de document est obligatoire.');

        await ecran.find('#type-depot-client').setValue('Pièce d’identité');
        // Corriger un champ efface son erreur
        expect(erreurSous('type-depot-client').exists()).toBe(false);
        await choisirFichier(fichier('notes.docx'));
        await deposer();
        expect(simple(erreurSous('fichier-depot-client').text())).toContain('Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : notes.docx.');

        // Un seul fichier : la limite se dit au singulier
        await choisirFichier(fichier('scan.pdf', 10_000_001));
        await deposer();
        expect(simple(erreurSous('fichier-depot-client').text())).toContain('Le fichier dépasse 10 Mo : choisissez-en un plus léger.');
        expect(appelsA('POST /documents/upload')).toHaveLength(0);
    });

    it('erreur du serveur sous le fichier', async () => {
        const refus = 'Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés.';
        await ouvrir('/mes-documents', { 'POST /documents/upload': { statut: 400, donnees: { erreur: refus, champs: { file: refus } } } });
        await cliquer('Déposer un document');
        await choisirFichier(fichier('faux.png'));
        await ecran.find('#type-depot-client').setValue('Relevé bancaire');
        await deposer();
        expect(simple(erreurSous('fichier-depot-client').text())).toContain(refus);
        // La fenêtre reste ouverte, la liste n'est pas relue
        expect(ecran.find('#formulaire-depot-client').exists()).toBe(true);
        expect(page.text()).not.toContain('Document reçu');
        expect(appelsA('GET /documents')).toHaveLength(1);
    });

    it('fiche : statut, motif, aperçu du fichier', async () => {
        await ouvrir('/mes-documents?document=40');
        expect(page.find('#liste-mes-documents').isVisible()).toBe(false);
        for (const attendu of ['Justificatif de domicile', 'facture.png', 'Déposé le 04/12/2026', 'Rejeté', 'Rejeté le 05/12/2026', 'Motif du rejet : Document de plus de trois mois']) {
            expect(fiche()).toContain(attendu);
        }
        expect(appelsA('GET /documents/40/fichier')).toHaveLength(1);
        expect(page.find('#mon-document img[src="blob:apercu"]').exists()).toBe(true);

        await cliquer('Retour à mes documents');
        expect(routeur.currentRoute.value.query).toEqual({});
        expect(page.find('#mon-document').exists()).toBe(false);
        expect(page.find('#liste-mes-documents').isVisible()).toBe(true);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:apercu');

        // En attente : la vérification à venir, et le lien vers son prêt
        await routeur.push('/mes-documents?document=42');
        await flushPromises();
        expect(fiche()).toContain('Votre document attend la vérification de la SCE.');
        expect(page.find('#mon-document a[href="/mes-prets?pret=3"]').text()).toContain('Prêt n° 3');
    });

    it('document introuvable : le message, et le retour', async () => {
        await ouvrir('/mes-documents?document=99');
        expect(fiche()).toContain('Ce document n’existe pas, ou plus.');
        expect(appelsA('GET /documents/99/fichier')).toHaveLength(0);
        await cliquer('Retour à mes documents');
        expect(routeur.currentRoute.value.query).toEqual({});
    });

    it('l’adresse ?deposer=1 ouvre le dépôt', async () => {
        await ouvrir('/mes-documents?deposer=1');
        expect(ecran.find('#formulaire-depot-client').exists()).toBe(true);
        // L'adresse est quittée : y revenir ne rouvre pas le dépôt
        expect(routeur.currentRoute.value.query).toEqual({});
    });
});
