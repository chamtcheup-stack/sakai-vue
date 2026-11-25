import { fauxServeur, jeton, profil, profilClient } from '@/essais/fauxServeur';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brancherSession } from './http';
import { connecter, deconnecter, ESPACE_CLIENT, ESPACE_PERSONNEL, estClient, estConnecte, peut, quandDeconnecte, raisonDeFin, rechargerProfil, session, terminer } from './session';

const MINUTE = 60_000;
const surFin = vi.fn();

const bouger = () => window.dispatchEvent(new Event('keydown'));

async function connecterPersonnel(reponses = {}) {
    const appels = fauxServeur({
        'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }),
        'GET /moi': { donnees: profil('ROLE_FINANCES', ['CONSULTER_COMPTES', 'GERER_COMPTES']) },
        'POST /auth/renouveler': () => ({ donnees: jeton('jeton-2', { heuresDeSession: 11 }) }),
        ...reponses
    });
    await connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1');
    return appels;
}

describe('session', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2026-11-24T08:00:00Z') });
        surFin.mockReset();
        raisonDeFin.value = null;
        brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });
        quandDeconnecte(surFin);
    });

    afterEach(() => {
        deconnecter();
        vi.useRealTimers();
    });

    it('ouvre la session du personnel avec ses droits', async () => {
        const appels = await connecterPersonnel();
        expect(appels[0]).toEqual({ cle: 'POST /auth/dashboard/connexion', corps: { email: 'essai@exemple.test', motDePasseSaisi: 'secret-1' }, jeton: null });
        expect(appels[1]).toMatchObject({ cle: 'GET /moi', jeton: 'Bearer jeton-1' });
        expect(estConnecte.value).toBe(true);
        expect(estClient.value).toBe(false);
        expect(peut('GERER_COMPTES')).toBe(true);
        expect(peut('GERER_UTILISATEURS')).toBe(false);
        expect(peut('GERER_UTILISATEURS', 'CONSULTER_COMPTES')).toBe(true);
        expect(peut()).toBe(true);
    });

    it('ouvre la session d’un client, qui n’a aucun droit du personnel', async () => {
        fauxServeur({ 'POST /auth/client/connexion': () => ({ donnees: jeton('jeton-c') }), 'GET /moi': { donnees: profilClient() } });
        await connecter(ESPACE_CLIENT, 'client@exemple.test', 'secret-1');
        expect(estClient.value).toBe(true);
        expect(peut('CONSULTER_COMPTES')).toBe(false);
    });

    it('n’écrit rien dans le navigateur', async () => {
        await connecterPersonnel();
        expect(localStorage.length).toBe(0);
        expect(sessionStorage.length).toBe(0);
        expect(document.cookie).toBe('');
    });

    it('ne laisse pas modifier la session depuis une page', async () => {
        await connecterPersonnel();
        const avertissement = vi.spyOn(console, 'warn').mockImplementation(() => {});
        session.jeton = 'autre';
        expect(session.jeton).toBe('jeton-1');
        expect(avertissement).toHaveBeenCalled();
        avertissement.mockRestore();
    });

    it('reste fermée quand les identifiants sont refusés', async () => {
        fauxServeur({ 'POST /auth/dashboard/connexion': { statut: 401, donnees: { erreur: 'Identifiants invalides' } } });
        await expect(connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'faux')).rejects.toMatchObject({ statut: 401 });
        expect(estConnecte.value).toBe(false);
        expect(session.jeton).toBeNull();
    });

    it('reste fermée quand le profil ne vient pas', async () => {
        fauxServeur({ 'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1') }), 'GET /moi': { statut: 503, donnees: { erreur: 'Indisponible' } } });
        await expect(connecter(ESPACE_PERSONNEL, 'essai@exemple.test', 'secret-1')).rejects.toMatchObject({ statut: 503 });
        expect(session.jeton).toBeNull();
    });

    it('oublie tout à la déconnexion, sans raison à afficher', async () => {
        await connecterPersonnel();
        deconnecter();
        expect([session.jeton, session.profil, estConnecte.value]).toEqual([null, null, false]);
        expect(surFin).toHaveBeenCalledWith(null);
        expect(raisonDeFin.value).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('renouvelle le jeton 5 minutes avant sa fin si l’utilisateur est actif', async () => {
        const appels = await connecterPersonnel();
        bouger();
        await vi.advanceTimersByTimeAsync(54 * MINUTE);
        expect(session.jeton).toBe('jeton-1');
        await vi.advanceTimersByTimeAsync(MINUTE);
        expect(session.jeton).toBe('jeton-2');
        expect(appels.at(-1)).toMatchObject({ cle: 'POST /auth/renouveler', jeton: 'Bearer jeton-1' });
        expect(surFin).not.toHaveBeenCalled();
    });

    it('s’arrête avant la fin du jeton si personne n’a bougé', async () => {
        const appels = await connecterPersonnel();
        await vi.advanceTimersByTimeAsync(60 * MINUTE);
        expect(estConnecte.value).toBe(false);
        expect(surFin).toHaveBeenCalledWith('Session fermée après une longue inactivité.');
        expect(raisonDeFin.value).toBe('Session fermée après une longue inactivité.');
        expect(appels.some((a) => a.cle === 'POST /auth/renouveler')).toBe(false);
    });

    it('compte une activité des 5 dernières minutes', async () => {
        await connecterPersonnel();
        await vi.advanceTimersByTimeAsync(57 * MINUTE);
        bouger();
        await vi.advanceTimersByTimeAsync(2.5 * MINUTE);
        expect(session.jeton).toBe('jeton-2');
    });

    it('ne compte pas l’activité d’avant le dernier renouvellement', async () => {
        await connecterPersonnel();
        bouger();
        await vi.advanceTimersByTimeAsync(55 * MINUTE);
        expect(session.jeton).toBe('jeton-2');
        await vi.advanceTimersByTimeAsync(60 * MINUTE);
        expect(estConnecte.value).toBe(false);
    });

    it('s’arrête à la durée maximale, sans essayer de renouveler', async () => {
        const appels = await connecterPersonnel({ 'POST /auth/dashboard/connexion': () => ({ donnees: jeton('jeton-1', { minutes: 20, heuresDeSession: 1 / 3 }) }) });
        bouger();
        await vi.advanceTimersByTimeAsync(20 * MINUTE);
        expect(surFin).toHaveBeenCalledWith('Votre session a atteint sa durée maximale : reconnectez-vous.');
        expect(appels.some((a) => a.cle === 'POST /auth/renouveler')).toBe(false);
    });

    it('donne la raison du serveur quand le renouvellement est refusé', async () => {
        await connecterPersonnel({ 'POST /auth/renouveler': { statut: 401, donnees: { erreur: 'Ce compte n’est plus utilisable : reconnectez-vous.' } } });
        bouger();
        await vi.advanceTimersByTimeAsync(55 * MINUTE);
        expect(surFin).toHaveBeenCalledWith('Ce compte n’est plus utilisable : reconnectez-vous.');
    });

    it('s’arrête sur une réponse 401 en cours de session, une seule fois', async () => {
        await connecterPersonnel();
        fauxServeur({ 'GET /moi': { statut: 401 } });
        await Promise.allSettled([rechargerProfil(), rechargerProfil()]);
        expect(estConnecte.value).toBe(false);
        expect(surFin).toHaveBeenCalledOnce();
    });

    it('ignore un profil arrivé après la déconnexion', async () => {
        await connecterPersonnel();
        let repondre;
        fauxServeur({ 'GET /moi': () => new Promise((resolve) => (repondre = resolve)) });
        const attente = rechargerProfil();
        await vi.advanceTimersByTimeAsync(0);
        deconnecter();
        repondre({ donnees: profil('ROLE_ADMIN', ['GERER_UTILISATEURS']) });
        await attente;
        expect(session.profil).toBeNull();
        expect(peut('GERER_UTILISATEURS')).toBe(false);
    });
});
