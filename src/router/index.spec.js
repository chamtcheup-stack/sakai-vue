import { fauxServeur, jeton, profil } from '@/essais/fauxServeur';
import { PAGES } from '@/navigation';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import router, { garde } from '.';

const aller = (chemin) => garde(router.resolve(chemin));
const ACCUEIL = { name: 'accueil' };

async function entrer(leProfil) {
    fauxServeur({ 'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }), 'GET /moi': { donnees: leProfil } });
    await connecter(ESPACE_PERSONNEL, leProfil.email, 'secret-1');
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

    it('envoie les autres rôles sur la SCE, et leur refuse la supervision', async () => {
        await entrer(profil('ROLE_SECRETARIAT', ['CONSULTER_ALERTES', 'TRAITER_ALERTES', 'INDICATEURS_FRAUDE']));
        expect(aller('/')).toEqual({ name: 'sce' });
        expect(aller('/sce')).toBeUndefined();
        expect(aller('/supervision')).toEqual(ACCUEIL);
    });

    it('déjà connecté, la connexion renvoie à l’accueil', async () => {
        await entrer(profil('ROLE_FINANCES'));
        expect(aller('/connexion')).toEqual(ACCUEIL);
    });

    it('une adresse inconnue ou une ancienne page ramène à l’accueil', () => {
        for (const chemin of ['/nulle/part', '/utilisateurs', '/mon-profil', '/clients', '/uikit/formlayout', '/landing', '/auth/login']) {
            const route = router.resolve(chemin);
            expect(route.name, chemin).toBe('inconnue');
            expect(route.matched[0].redirect, chemin).toBe('/');
        }
    });

    it('a une route pour chaque page du plan', () => {
        PAGES.forEach((page) => expect(router.resolve(page.chemin).name).toBe(page.nom));
    });
});
