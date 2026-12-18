import { fauxServeur, jeton, profil, profilClient } from '@/essais/fauxServeur';
import { PAGES } from '@/navigation';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import router, { garde } from '.';

const aller = (chemin) => garde(router.resolve(chemin));
const ACCUEIL = { name: 'accueil' };

async function entrer(leProfil) {
    fauxServeur({ 'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }), 'GET /moi': { donnees: leProfil } });
    await connecter(ESPACE_PERSONNEL, leProfil.email, 'secret-1');
}

async function entrerClient() {
    fauxServeur({ 'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }), 'GET /moi': { donnees: profilClient() } });
    await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
}

describe('garde des pages', () => {
    beforeEach(() => brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer }));
    afterEach(deconnecter);

    it('sans session, seule la connexion s’ouvre', () => {
        expect(aller('/connexion')).toBeUndefined();
        for (const route of router.getRoutes().filter((r) => r.name && r.name !== 'connexion')) {
            const cible = garde({ name: route.name, meta: route.meta, fullPath: route.path });
            expect(cible, route.path).toMatchObject({ name: 'connexion' });
        }
    });

    it('se souvient de la page demandée, sauf l’accueil', () => {
        expect(aller('/')).toEqual({ name: 'connexion', query: {} });
        expect(aller('/supervision?onglet=journal')).toEqual({ name: 'connexion', query: { retour: '/supervision?onglet=journal' } });
    });

    it('envoie l’administrateur sur la supervision, et lui ouvre les deux pages', async () => {
        await entrer(profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'GERER_UTILISATEURS']));
        expect(aller('/')).toEqual({ name: 'supervision' });
        expect(aller('/supervision')).toBeUndefined();
        expect(aller('/sce')).toBeUndefined();
    });

    it('ouvre les modèles de fraude à l’administrateur seul, qui arrive toujours sur la supervision', async () => {
        await entrer(profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'GERER_MODELES', 'CONSULTER_FRAUDE']));
        expect(aller('/')).toEqual({ name: 'supervision' });
        expect(aller('/modeles-fraude?modele=3')).toBeUndefined();
        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE']));
        expect(aller('/modeles-fraude')).toEqual(ACCUEIL);
        expect(aller('/')).toEqual({ name: 'fraude' });
    });

    it('envoie les autres rôles sur la SCE, et leur refuse la supervision', async () => {
        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_ALERTES', 'TRAITER_ALERTES', 'INDICATEURS_FRAUDE']));
        expect(aller('/')).toEqual({ name: 'sce' });
        expect(aller('/sce')).toBeUndefined();
        expect(aller('/supervision')).toEqual(ACCUEIL);
    });

    it('envoie les Finances au guichet, et le Secrétariat sur la console de fraude', async () => {
        await entrer(profil('ROLE_FINANCES', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'GERER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS']));
        expect(aller('/')).toEqual({ name: 'guichet' });
        expect(aller('/guichet?compte=12')).toBeUndefined();
        expect(aller('/comptes')).toBeUndefined();
        expect(aller('/fraude')).toEqual(ACCUEIL);
        deconnecter();

        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'GERER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE']));
        expect(aller('/')).toEqual({ name: 'fraude' });
        expect(aller('/clients?client=3')).toBeUndefined();
        expect(aller('/guichet')).toEqual(ACCUEIL);
    });

    it('refuse le guichet aux Engagements, et l’ouvre en lecture à l’administrateur', async () => {
        await entrer(profil('ROLE_ENGAGEMENTS', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES']));
        expect(aller('/guichet')).toEqual(ACCUEIL);
        expect(aller('/comptes?compte=4')).toBeUndefined();
        deconnecter();

        await entrer(profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'CONSULTER_OPERATIONS', 'CONSULTER_FRAUDE']));
        expect(aller('/guichet')).toBeUndefined();
        expect(aller('/fraude')).toBeUndefined();
    });

    it('envoie les Engagements sur les demandes de prêt ; ouvre le recouvrement aux Finances, pas au Secrétariat', async () => {
        await entrer(profil('ROLE_ENGAGEMENTS', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DEMANDES', 'DECIDER_DEMANDES', 'CONSULTER_PRETS', 'GERER_PRETS']));
        expect(aller('/')).toEqual({ name: 'demandes' });
        expect(aller('/demandes-pret?client=5')).toBeUndefined();
        expect(aller('/prets?pret=3')).toBeUndefined();
        expect(aller('/recouvrement')).toBeUndefined();
        deconnecter();

        await entrer(profil('ROLE_FINANCES', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'ENCAISSER_ECHEANCES']));
        expect(aller('/')).toEqual({ name: 'guichet' });
        expect(aller('/recouvrement')).toBeUndefined();
        deconnecter();

        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'GERER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE']));
        expect(aller('/recouvrement')).toEqual(ACCUEIL);
        expect(aller('/demandes-pret')).toEqual(ACCUEIL);
        expect(aller('/prets')).toEqual(ACCUEIL);
    });

    it('ouvre les documents au Secrétariat et aux Engagements, pas aux Finances', async () => {
        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_DOCUMENTS', 'VERIFIER_DOCUMENTS', 'CONSULTER_FRAUDE', 'TRAITER_FRAUDE', 'DETECTER_ANOMALIES']));
        expect(aller('/')).toEqual({ name: 'fraude' });
        expect(aller('/documents?client=5')).toBeUndefined();
        expect(aller('/documents?document=42')).toBeUndefined();
        deconnecter();

        await entrer(profil('ROLE_ENGAGEMENTS', ['CONSULTER_CLIENTS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_DOCUMENTS']));
        expect(aller('/documents')).toBeUndefined();
        deconnecter();

        await entrer(profil('ROLE_FINANCES', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS']));
        expect(aller('/documents')).toEqual(ACCUEIL);
    });

    // Depuis le 2026-12-18, l’assistant est à qui a le droit INTERROGER_ASSISTANT (tout le personnel), Finances comprises ;
    // lire les documents ne suffit plus
    it('ouvre l’assistant à qui peut l’interroger, Finances comprises, sans en faire une page d’accueil', async () => {
        expect(router.resolve('/assistant').name).toBe('assistant');
        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'CONSULTER_DOCUMENTS', 'CONSULTER_FRAUDE', 'INTERROGER_ASSISTANT']));
        expect(aller('/assistant')).toBeUndefined();
        expect(aller('/assistant?onglet=textes')).toBeUndefined();
        expect(aller('/')).toEqual({ name: 'fraude' });
        deconnecter();

        await entrer(profil('ROLE_ENGAGEMENTS', ['CONSULTER_CLIENTS', 'CONSULTER_DEMANDES', 'CONSULTER_DOCUMENTS', 'INTERROGER_ASSISTANT']));
        expect(aller('/assistant')).toBeUndefined();
        expect(aller('/')).toEqual({ name: 'demandes' });
        deconnecter();

        await entrer(profil('ROLE_FINANCES', ['CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS', 'INTERROGER_ASSISTANT']));
        expect(aller('/assistant')).toBeUndefined();
        expect(aller('/')).toEqual({ name: 'guichet' });
        deconnecter();

        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_CLIENTS', 'CONSULTER_DOCUMENTS', 'CONSULTER_FRAUDE']));
        expect(aller('/assistant')).toEqual(ACCUEIL);
    });

    it('déjà connecté, la connexion renvoie à l’accueil', async () => {
        await entrer(profil('ROLE_FINANCES'));
        expect(aller('/connexion')).toEqual(ACCUEIL);
    });

    it('envoie le client sur son accueil et lui refuse chaque page du personnel', async () => {
        await entrerClient();
        expect(aller('/')).toEqual({ name: 'espace' });
        expect(aller('/mon-espace')).toBeUndefined();
        for (const page of PAGES.filter((p) => !p.client)) {
            expect(aller(page.chemin), page.chemin).toEqual(ACCUEIL);
        }
        // La SCE (sans permission) n'est plus ouverte au client : le serveur la lui refuserait
        expect(aller('/sce')).toEqual(ACCUEIL);
    });

    it('refuse chaque page du client au personnel', async () => {
        await entrer(profil('ROLE_ADMIN', ['CONSULTER_MIGRATION', 'GERER_UTILISATEURS', 'CONSULTER_CLIENTS', 'CONSULTER_COMPTES', 'CONSULTER_OPERATIONS', 'CONSULTER_DEMANDES', 'CONSULTER_PRETS', 'CONSULTER_DOCUMENTS']));
        for (const page of PAGES.filter((p) => p.client)) {
            expect(aller(page.chemin), page.chemin).toEqual(ACCUEIL);
        }
        expect(aller('/')).toEqual({ name: 'supervision' });
    });

    it('déjà connecté, le client qui ouvre la connexion revient à l’accueil', async () => {
        await entrerClient();
        expect(aller('/connexion')).toEqual(ACCUEIL);
    });

    it('une adresse inconnue ou une ancienne page ramène à l’accueil', () => {
        for (const chemin of ['/nulle/part', '/utilisateurs', '/mon-profil', '/clients/3', '/uikit/formlayout', '/landing', '/auth/login']) {
            const route = router.resolve(chemin);
            expect(route.name, chemin).toBe('inconnue');
            expect(route.matched[0].redirect, chemin).toBe('/');
        }
    });

    it('a une route pour chaque page du plan', () => {
        PAGES.forEach((page) => expect(router.resolve(page.chemin).name).toBe(page.nom));
        // Et une vue : une page du plan sans vue s'ouvrirait vide
        PAGES.forEach((page) => expect(router.resolve(page.chemin).matched.at(-1).components?.default, page.nom).toBeTruthy());
    });
});
