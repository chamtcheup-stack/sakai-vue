import { describe, expect, it } from 'vitest';
import { ErreurApi, versErreurApi } from './erreurs';

const reponse = (status, data) => ({ response: { status, data } });

describe('versErreurApi', () => {
    it('garde le message et les champs du serveur', () => {
        const erreur = versErreurApi(reponse(400, { erreur: 'Montant invalide', champs: { montant: 'Montant invalide' } }));
        expect(erreur).toBeInstanceOf(ErreurApi);
        expect(erreur.statut).toBe(400);
        expect(erreur.message).toBe('Montant invalide');
        expect(erreur.champs).toEqual({ montant: 'Montant invalide' });
    });

    it('explique un refus d’accès en clair', () => {
        expect(versErreurApi(reponse(403, { erreur: 'Accès refusé' })).message).toBe('Vous n’avez pas le droit de faire cette action.');
    });

    it('dit que le serveur ne répond pas, y compris derrière le proxy de développement', () => {
        for (const panne of [new Error('Network Error'), reponse(500, ''), reponse(502, '<html>'), reponse(504, '')]) {
            expect(versErreurApi(panne).message).toContain('Le serveur ne répond pas');
        }
    });

    it('distingue une vraie erreur du serveur d’un serveur arrêté', () => {
        const erreur = versErreurApi(reponse(500, { erreur: 'Une erreur interne s’est produite' }));
        expect(erreur.statut).toBe(500);
        expect(erreur.message).toBe('Une erreur interne s’est produite');
    });

    it('a un message même quand le serveur n’en donne pas', () => {
        expect(versErreurApi(reponse(404, '')).message).toBe('Élément introuvable.');
        expect(versErreurApi(reponse(418, '')).message).toBe('Une erreur inattendue est survenue.');
    });

    it('garde la liste des problèmes d’un refus', () => {
        const erreur = versErreurApi(reponse(409, { erreur: 'Activation refusée', problemes: ['Principe des quatre yeux : demandez à un autre utilisateur.'] }));
        expect(erreur.message).toBe('Activation refusée');
        expect(erreur.problemes).toEqual(['Principe des quatre yeux : demandez à un autre utilisateur.']);
        expect(versErreurApi(reponse(400, { erreur: 'Montant invalide' })).problemes).toEqual([]);
        expect(versErreurApi(reponse(409, { erreur: 'Refus', problemes: 'pas une liste' })).problemes).toEqual([]);
        expect(new ErreurApi(400, 'Refus').problemes).toEqual([]);
    });

    it('laisse une ErreurApi telle quelle', () => {
        const erreur = new ErreurApi(400, 'Déjà traduite');
        expect(versErreurApi(erreur)).toBe(erreur);
    });
});
