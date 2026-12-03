import { fauxServeur } from '@/essais/fauxServeur';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { useListeServeur } from './listes';

describe('liste paginée par le serveur', () => {
    it('demande la première page, sans les filtres vides, et lit le total', async () => {
        const appels = fauxServeur({ 'GET /clients': { donnees: [{ idClient: 1 }], entetes: { 'x-total-count': '41' } } });
        const filtres = { recherche: 'Ndjock', ville: '', typeClient: null };
        const liste = useListeServeur('/clients', { filtres: () => filtres });

        await liste.charger();

        expect(appels[0].params).toEqual({ page: 0, taille: 20, recherche: 'Ndjock' });
        expect(liste.lignes).toEqual([{ idClient: 1 }]);
        expect(liste.total).toBe(41);
        expect(liste.chargement).toBe(false);
    });

    it('suit la pagination et le tri du tableau, puis recommence à la première page', async () => {
        const appels = fauxServeur({ 'GET /comptes': { donnees: [] } });
        const liste = useListeServeur('/comptes', { tri: 'dateOuverture,desc' });

        await liste.surPage({ first: 40, rows: 20 });
        expect(appels.at(-1).params).toEqual({ page: 2, taille: 20, tri: 'dateOuverture,desc' });

        await liste.surTri({ sortField: 'nom', sortOrder: -1 });
        expect(appels.at(-1).params).toEqual({ page: 0, taille: 20, tri: 'nom,desc' });
        await liste.surTri({ sortField: 'solde', sortOrder: 1 });
        expect(appels.at(-1).params.tri).toBe('solde,asc');

        await liste.surPage({ first: 60, rows: 30 });
        expect(appels.at(-1).params).toMatchObject({ page: 2, taille: 30 });
        await liste.recommencer();
        expect(appels.at(-1).params).toMatchObject({ page: 0, taille: 30 });
        expect(liste.premiere).toBe(0);
    });

    it('ignore une réponse arrivée après celle d’une demande plus récente', async () => {
        const attentes = [];
        fauxServeur({ 'GET /transactions': () => new Promise((repondre) => attentes.push(repondre)) });
        const filtres = { recherche: 'ancien' };
        const liste = useListeServeur('/transactions', { filtres: () => filtres });

        const premiere = liste.charger();
        filtres.recherche = 'nouveau';
        const seconde = liste.charger();
        await flushPromises();
        attentes[1]({ donnees: [{ id: 'nouveau' }], entetes: { 'x-total-count': '1' } });
        await seconde;
        attentes[0]({ donnees: [{ id: 'ancien' }, { id: 'ancien-2' }], entetes: { 'x-total-count': '2' } });
        await premiere;

        expect(liste.lignes).toEqual([{ id: 'nouveau' }]);
        expect(liste.total).toBe(1);
        expect(liste.chargement).toBe(false);
    });

    it('garde l’erreur du serveur pour l’afficher, et vide la liste', async () => {
        fauxServeur({ 'GET /clients': { statut: 400, donnees: { erreur: 'Taille de page invalide' } } });
        const liste = useListeServeur('/clients');

        await liste.charger();

        expect(liste.erreur.message).toBe('Taille de page invalide');
        expect(liste.lignes).toEqual([]);
        expect(liste.total).toBe(0);
    });
});
