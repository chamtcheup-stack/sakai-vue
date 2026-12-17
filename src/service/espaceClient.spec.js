import { describe, expect, it } from 'vitest';
import { controlerVirement, entierPositif, estActif, montantSigne, normaliserNumero, resumePret, totalDesComptes } from './espaceClient';

const simple = (texte) => texte.replace(/[\s\u00a0\u202f]+/g, ' ');

describe('aides de l’espace client', () => {
    it('estActif : un statut absent compte actif', () => {
        expect(estActif({ statut: 'ACTIF' })).toBe(true);
        expect(estActif({ statut: 'actif' })).toBe(true);
        expect(estActif({ statut: null })).toBe(true);
        expect(estActif({})).toBe(true);
        expect(estActif({ statut: 'BLOQUE' })).toBe(false);
        expect(estActif({ statut: 'FERME' })).toBe(false);
    });

    it('totalDesComptes : comptes non fermés, même devise, à partir de deux', () => {
        const courant = { solde: 150000, devise: 'XAF', statut: 'ACTIF' };
        const epargneBloquee = { solde: 25000, devise: 'XAF', statut: 'BLOQUE' };
        const ferme = { solde: 999, devise: 'XAF', statut: 'ferme' };
        expect(totalDesComptes([courant, epargneBloquee, ferme])).toEqual({ montant: 175000, devise: 'XAF' });
        // Un seul compte non fermé : pas de total
        expect(totalDesComptes([courant, ferme])).toBeNull();
        expect(totalDesComptes([courant, { ...epargneBloquee, devise: 'EUR' }])).toBeNull();
        // Devise absente : le franc CFA
        expect(totalDesComptes([courant, { solde: 5000, devise: null }])).toEqual({ montant: 155000, devise: 'XAF' });
        expect(totalDesComptes([])).toBeNull();
    });

    it('montantSigne : + pour un crédit, − pour un débit', () => {
        expect(simple(montantSigne({ montant: 200000, sens: 'CREDIT' }))).toBe('+ 200 000 FCFA');
        expect(simple(montantSigne({ montant: 50000, sens: 'DEBIT' }))).toBe('− 50 000 FCFA');
        expect(simple(montantSigne({ montant: 1000, sens: 'DEBIT' }, 'EUR'))).toBe('− 1 000 EUR');
        expect(simple(montantSigne({ montant: 500 }))).toBe('500 FCFA');
    });

    it('normaliserNumero : sans espaces, en majuscules, comme le serveur', () => {
        expect(normaliserNumero(' cm 0000 000099 ')).toBe('CM0000000099');
        expect(normaliserNumero(null)).toBe('');
        expect(normaliserNumero(undefined)).toBe('');
    });

    it('controlerVirement : toutes les erreurs à la fois', () => {
        expect(controlerVirement({ compte: null, numero: '  ', montant: null })).toEqual({
            idCompteSource: 'Le compte à débiter est obligatoire.',
            numeroCompteDestination: 'Le numéro du compte destinataire est obligatoire.',
            montant: 'Le montant du virement doit être supérieur à 0.'
        });
        const courant = { idCompte: 12, numeroCompte: 'CM0000000012', solde: 150000, devise: 'XAF' };
        expect(controlerVirement({ compte: courant, numero: ' cm 0000 000012 ', montant: 0 })).toEqual({
            numeroCompteDestination: 'Le compte destinataire doit être différent du compte débité.',
            montant: 'Le montant du virement doit être supérieur à 0.'
        });
        const tropGrand = controlerVirement({ compte: courant, numero: 'CM0000000099', montant: 200000 });
        expect(Object.keys(tropGrand)).toEqual(['montant']);
        expect(simple(tropGrand.montant)).toBe('Le montant dépasse le solde de ce compte (150 000 FCFA).');
        // Tout le solde : permis
        expect(controlerVirement({ compte: courant, numero: 'CM0000000099', montant: 150000 })).toEqual({});
    });

    it('entierPositif : un identifiant lu dans l’adresse', () => {
        expect(entierPositif('12')).toBe(12);
        expect(entierPositif(12)).toBe(12);
        for (const valeur of ['abc', '0', '-3', '1.5', '', undefined, null, ['12', '13']]) {
            expect(entierPositif(valeur), String(valeur)).toBeNull();
        }
    });

    it('resumePret : déjà payé, reste dû, prochaine échéance et retards', () => {
        const AUJOURDHUI = new Date(2026, 11, 10, 12, 0, 0);
        const premiere = { idEcheance: 101, numeroEcheance: 1, dateEcheance: '2026-11-05', montantDu: 100000, montantPaye: 100000, statutPaiement: 'PAYEE' };
        // Payée en partie et passée : son statut enregistré dit encore « à venir »
        const deuxieme = { idEcheance: 102, numeroEcheance: 2, dateEcheance: '2026-12-05', montantDu: 100000, montantPaye: 40000, statutPaiement: 'A_VENIR' };
        const troisieme = { idEcheance: 103, numeroEcheance: 3, dateEcheance: '2027-01-05', montantDu: 100000, montantPaye: null, statutPaiement: 'A_VENIR' };

        // Dans le désordre : la prochaine est la plus ancienne non payée
        expect(resumePret([troisieme, premiere, deuxieme], AUJOURDHUI)).toEqual({ paye: 140000, resteDu: 160000, prochaine: { dateEcheance: '2026-12-05', reste: 60000 }, enRetard: 1 });
        expect(resumePret([], AUJOURDHUI)).toEqual({ paye: 0, resteDu: 0, prochaine: null, enRetard: 0 });
        // Payée sans montant enregistré : son montant dû compte comme payé
        expect(resumePret([{ ...premiere, montantPaye: null }], AUJOURDHUI)).toEqual({ paye: 100000, resteDu: 0, prochaine: null, enRetard: 0 });
        // Même date : le numéro départage
        const bis = { ...troisieme, idEcheance: 104, numeroEcheance: 4, dateEcheance: '2026-12-05', montantPaye: null };
        expect(resumePret([bis, deuxieme], AUJOURDHUI).prochaine).toEqual({ dateEcheance: '2026-12-05', reste: 60000 });
        // Des centimes : les sommes restent justes
        const centimes = [0.1, 0.2].map((montantDu, i) => ({ ...troisieme, idEcheance: 200 + i, numeroEcheance: i + 1, montantDu }));
        expect(resumePret(centimes, AUJOURDHUI).resteDu).toBe(0.3);
    });
});
