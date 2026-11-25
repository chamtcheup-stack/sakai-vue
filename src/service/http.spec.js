import { fauxServeur } from '@/essais/fauxServeur';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { brancherSession, http, total } from './http';

describe('http', () => {
    let jeton;
    const sessionExpiree = vi.fn();

    beforeEach(() => {
        jeton = 'jeton-A';
        sessionExpiree.mockReset();
        brancherSession({ jeton: () => jeton, sessionExpiree });
    });

    it('ajoute le jeton de la session', async () => {
        const appels = fauxServeur({ 'GET /clients': { donnees: [] } });
        await http.get('/clients');
        expect(appels[0].jeton).toBe('Bearer jeton-A');
    });

    it('n’envoie aucun jeton sans session, ni sur un appel « sansSession »', async () => {
        const appels = fauxServeur({ 'GET /clients': { donnees: [] }, 'POST /auth/client/connexion': { donnees: {} } });
        await http.post('/auth/client/connexion', {}, { sansSession: true });
        jeton = null;
        await http.get('/clients');
        expect(appels.map((a) => a.jeton)).toEqual([null, null]);
    });

    it('ferme la session sur une réponse 401', async () => {
        fauxServeur({ 'GET /clients': { statut: 401, donnees: { erreur: 'Jeton expiré' } } });
        await expect(http.get('/clients')).rejects.toMatchObject({ statut: 401 });
        expect(sessionExpiree).toHaveBeenCalledOnce();
    });

    it('ne ferme pas la session sur une connexion ratée', async () => {
        fauxServeur({ 'POST /auth/client/connexion': { statut: 401, donnees: { erreur: 'Identifiants invalides' } } });
        await expect(http.post('/auth/client/connexion', {}, { sansSession: true })).rejects.toMatchObject({ statut: 401 });
        expect(sessionExpiree).not.toHaveBeenCalled();
    });

    it('ne ferme pas la session suivante pour une réponse en retard de la précédente', async () => {
        fauxServeur({
            'GET /clients': () => {
                jeton = 'jeton-B';
                return { statut: 401 };
            }
        });
        await expect(http.get('/clients')).rejects.toMatchObject({ statut: 401 });
        expect(sessionExpiree).not.toHaveBeenCalled();
    });

    it('ne ferme pas la session sur un refus d’accès', async () => {
        fauxServeur({ 'GET /utilisateurs': { statut: 403 } });
        await expect(http.get('/utilisateurs')).rejects.toMatchObject({ statut: 403 });
        expect(sessionExpiree).not.toHaveBeenCalled();
    });
});

describe('total', () => {
    it('lit le total de l’en-tête, sinon la longueur de la liste', () => {
        expect(total({ headers: { 'x-total-count': '180' }, data: [1, 2] })).toBe(180);
        expect(total({ headers: { 'x-total-count': '0' }, data: [] })).toBe(0);
        expect(total({ headers: {}, data: [1, 2] })).toBe(2);
        expect(total({ headers: {}, data: null })).toBe(0);
    });
});
