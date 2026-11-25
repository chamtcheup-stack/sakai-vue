import { fauxServeur, jeton, profil, profilClient } from '@/essais/fauxServeur';
import { MENU_CLIENT, MENU_PERSONNEL, PAGES } from '@/navigation';
import { brancherSession } from '@/service/http';
import { connecter, deconnecter, ESPACE_CLIENT, ESPACE_PERSONNEL, session, terminer } from '@/service/session';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import router, { garde } from '.';

const aller = (chemin) => garde(router.resolve(chemin));
const REFUS = { name: 'acces-refuse' };

async function entrer(leProfil) {
    const espace = leProfil.type === 'CLIENT' ? ESPACE_CLIENT : ESPACE_PERSONNEL;
    fauxServeur({ [`POST /auth/${espace}/connexion`]: () => ({ donnees: jeton('jeton-1') }), 'GET /moi': { donnees: leProfil } });
    await connecter(espace, leProfil.email, 'secret-1');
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
        expect(aller('/clients?recherche=abc')).toEqual({ name: 'connexion', query: { retour: '/clients?recherche=abc' } });
    });

    it('ouvre au personnel les pages de ses droits, et refuse les autres', async () => {
        await entrer(profil('ROLE_FINANCES', ['CONSULTER_COMPTES', 'FAIRE_OPERATIONS']));
        expect(aller('/')).toBeUndefined();
        expect(aller('/comptes')).toBeUndefined();
        expect(aller('/operations')).toBeUndefined();
        expect(aller('/mon-profil')).toBeUndefined();
        expect(aller('/utilisateurs')).toEqual(REFUS);
        expect(aller('/audit')).toEqual(REFUS);
    });

    it('refuse les pages du client au personnel, même administrateur', async () => {
        await entrer(profil('ROLE_ADMIN', ['GERER_UTILISATEURS']));
        for (const page of MENU_CLIENT.flatMap((s) => s.pages).filter((p) => p.client)) {
            expect(aller(page.chemin), page.chemin).toEqual(REFUS);
        }
    });

    it('refuse toutes les pages du personnel au client', async () => {
        await entrer(profilClient());
        expect(aller('/virement')).toBeUndefined();
        for (const page of MENU_PERSONNEL.flatMap((s) => s.pages).filter((p) => p.nom !== 'accueil')) {
            expect(aller(page.chemin), page.chemin).toEqual(REFUS);
        }
    });

    it('déjà connecté, la connexion renvoie à l’accueil', async () => {
        await entrer(profilClient());
        expect(aller('/connexion')).toEqual({ name: 'accueil' });
    });

    it('une adresse inconnue donne la page introuvable', async () => {
        await entrer(profilClient());
        expect(aller('/nulle/part')).toBeUndefined();
        expect(router.resolve('/nulle/part').name).toBe('page-inconnue');
    });

    it('n’a gardé aucune page de démonstration', () => {
        for (const chemin of ['/uikit/formlayout', '/landing', '/auth/login', '/pages/crud', '/blocks']) {
            expect(router.resolve(chemin).name, chemin).toBe('page-inconnue');
        }
    });

    it('a une route pour chaque page du plan', () => {
        PAGES.forEach((page) => expect(router.resolve(page.chemin).name).toBe(page.nom));
    });
});
