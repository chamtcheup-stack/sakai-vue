import { describe, expect, it } from 'vitest';
import { ErreurApi } from './erreurs';
import { useFormulaire } from './formulaire';

describe('useFormulaire', () => {
    it('range les erreurs du serveur sous leurs champs, sans les répéter en haut', async () => {
        const { envoyer, erreurs, message, occupe } = useFormulaire();
        const reussi = await envoyer(() => Promise.reject(new ErreurApi(400, 'Données invalides', { email: 'Déjà utilisée' })));
        expect(reussi).toBe(false);
        expect(erreurs).toEqual({ email: 'Déjà utilisée' });
        expect(message.value).toBe('');
        expect(occupe.value).toBe(false);
    });

    it('montre en haut une erreur sans champ, puis l’efface au nouvel essai', async () => {
        const { envoyer, message } = useFormulaire();
        await envoyer(() => Promise.reject(new ErreurApi(503, 'Service indisponible')));
        expect(message.value).toBe('Service indisponible');
        expect(await envoyer(() => Promise.resolve())).toBe(true);
        expect(message.value).toBe('');
    });

    it('garde la liste des problèmes d’un refus, puis la vide au nouvel essai', async () => {
        const { envoyer, message, problemes } = useFormulaire();
        await envoyer(() => Promise.reject(new ErreurApi(409, 'Activation refusée', {}, ['Principe des quatre yeux : demande à un autre utilisateur.'])));
        expect(message.value).toBe('Activation refusée');
        expect(problemes.value).toEqual(['Principe des quatre yeux : demande à un autre utilisateur.']);
        expect(await envoyer(() => Promise.resolve())).toBe(true);
        expect(problemes.value).toEqual([]);
    });

    it('n’envoie pas deux fois pendant un envoi', async () => {
        const { envoyer } = useFormulaire();
        let fin;
        let envois = 0;
        const premier = envoyer(() => {
            envois++;
            return new Promise((resolve) => (fin = resolve));
        });
        expect(await envoyer(() => Promise.resolve(envois++))).toBe(false);
        fin();
        expect(await premier).toBe(true);
        expect(envois).toBe(1);
    });

    it('ne cache pas une erreur du programme', async () => {
        const { envoyer, occupe } = useFormulaire();
        await expect(envoyer(() => Promise.reject(new TypeError('bogue')))).rejects.toThrow('bogue');
        expect(occupe.value).toBe(false);
    });
});
