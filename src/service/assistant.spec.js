import { fauxServeur } from '@/essais/fauxServeur';
import { describe, expect, it } from 'vitest';
import { ASSISTANT_INACTIF, DELAI_ANALYSE, DELAI_QUESTION, enregistrerTexte, lireTexte, listerTextes, poserQuestion, QUESTION_MAX, supprimerTexte, TEXTE_MAX, TITRE_MAX, verifierQuestion, verifierTexte } from './assistant';

const RESUME = { idTexte: 3, titre: 'Procédure prêt', dateMiseAJour: '2026-12-17T10:00:00', nombrePassages: 2 };
const SAISIE = { titre: 'Procédure prêt', texte: 'Le client fournit sa carte d’identité.' };

describe('assistant', () => {
    it('reprend les limites et les délais du serveur', () => {
        expect([QUESTION_MAX, TITRE_MAX, TEXTE_MAX]).toEqual([1000, 255, 100_000]);
        expect(DELAI_QUESTION).toBe(150_000);
        expect(DELAI_ANALYSE).toBe(300_000);
    });

    it('pose la question et attend la réponse jusqu’à 150 s', async () => {
        const reponse = { reponse: 'Sa carte d’identité.', sources: [{ titre: 'Procédure prêt', numero: 2, score: 0.91, extrait: 'Le client fournit…' }] };
        const appels = fauxServeur({ 'POST /rag/question': { donnees: reponse } });

        expect(await poserQuestion('Quelles pièces ?')).toEqual(reponse);
        expect(appels.map((a) => [a.cle, a.corps, a.delai])).toEqual([['POST /rag/question', { question: 'Quelles pièces ?' }, 150_000]]);
    });

    it('lit, ajoute, modifie et supprime les textes ; un enregistrement attend jusqu’à 300 s', async () => {
        const appels = fauxServeur({
            'GET /rag/textes': { donnees: [RESUME] },
            'GET /rag/textes/3': { donnees: { ...RESUME, texte: SAISIE.texte } },
            'POST /rag/textes': { statut: 201, donnees: RESUME },
            'PUT /rag/textes/3': { donnees: RESUME },
            'DELETE /rag/textes/3': { statut: 204 }
        });

        expect(await listerTextes()).toEqual([RESUME]);
        expect((await lireTexte(3)).texte).toBe(SAISIE.texte);
        expect(await enregistrerTexte(null, SAISIE)).toEqual(RESUME);
        expect(await enregistrerTexte(3, SAISIE)).toEqual(RESUME);
        await supprimerTexte(3);

        expect(appels.map((a) => [a.cle, a.corps, a.delai])).toEqual([
            ['GET /rag/textes', null, undefined],
            ['GET /rag/textes/3', null, undefined],
            ['POST /rag/textes', SAISIE, 300_000],
            ['PUT /rag/textes/3', SAISIE, 300_000],
            ['DELETE /rag/textes/3', null, undefined]
        ]);
    });

    it('dit que l’assistant n’est pas activé quand la question ou la liste répond 404', async () => {
        fauxServeur({});

        await expect(poserQuestion('Bonjour ?')).rejects.toMatchObject({ statut: 404, message: 'L’assistant n’est pas activé sur le serveur. Prévenez l’administrateur.' });
        await expect(listerTextes()).rejects.toMatchObject({ statut: 404, message: ASSISTANT_INACTIF });
    });

    it('garde le message du serveur pour une panne, et pour un texte disparu', async () => {
        const panne = "L'assistant ne peut pas joindre Amazon Bedrock : trop de demandes en même temps, réessayez dans un instant.";
        fauxServeur({
            'POST /rag/question': { statut: 503, donnees: { erreur: panne } },
            'GET /rag/textes/9': { statut: 404, donnees: { erreur: 'Texte introuvable' } }
        });

        await expect(poserQuestion('Bonjour ?')).rejects.toMatchObject({ statut: 503, message: panne });
        await expect(lireTexte(9)).rejects.toMatchObject({ statut: 404, message: 'Texte introuvable' });
    });

    it('arrête sur place une question vide ou trop longue', () => {
        expect(verifierQuestion('   ')).toBe('La question est obligatoire.');
        expect(verifierQuestion(null)).toBe('La question est obligatoire.');
        expect(verifierQuestion('x'.repeat(1001))).toBe('La question fait 1 000 caractères au plus.');
        // Comme le serveur, les espaces du bord ne comptent pas
        expect(verifierQuestion(` ${'x'.repeat(1000)} `)).toBe('');
    });

    it('arrête sur place un titre ou un texte vide ou trop long', () => {
        expect(verifierTexte({ titre: ' ', texte: '' })).toEqual({ titre: 'Le titre est obligatoire.', texte: 'Le texte est obligatoire.' });
        expect(verifierTexte({ titre: 'x'.repeat(256), texte: 'x'.repeat(100_001) })).toEqual({ titre: 'Le titre fait 255 caractères au plus.', texte: 'Le texte fait 100 000 caractères au plus.' });
        expect(verifierTexte({ titre: ` ${'x'.repeat(255)} `, texte: ` ${'x'.repeat(100_000)} ` })).toEqual({});
    });
});
