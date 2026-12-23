import { describe, expect, it } from 'vitest';
import { date, dateHeure, decimal, duree, fourchette, montant, nombre, nombreSigne, pourcent, pourcentage, taux, valeurIndicateur } from './format';

// Les espaces des nombres français sont insécables : on les ramène à une espace simple pour comparer
const simple = (texte) => texte.replace(/[\u00a0\u202f]/g, ' ');

describe('format', () => {
    it('écrit les montants en FCFA, sans centimes', () => {
        expect(simple(montant(1250000))).toBe('1 250 000 FCFA');
        expect(simple(montant('1250000.00'))).toBe('1 250 000 FCFA');
        expect(simple(montant(0))).toBe('0 FCFA');
    });

    it('garde un montant sur une seule ligne', () => {
        expect(montant(1250000)).not.toContain(' ');
    });

    it('écrit un montant dans la devise de son compte, le franc CFA en FCFA', () => {
        expect(simple(montant(1500, 'EUR'))).toBe('1 500 EUR');
        expect(simple(montant(1500, 'xaf'))).toBe('1 500 FCFA');
        expect(simple(montant(1500, null))).toBe('1 500 FCFA');
        expect(montant(null, 'EUR')).toBe('—');
    });

    it('écrit les nombres', () => {
        expect(simple(nombre(12345))).toBe('12 345');
    });

    it('écrit un écart avec son signe, sauf zéro', () => {
        expect(simple(nombreSigne(2))).toBe('+2');
        expect(simple(nombreSigne(-3))).toBe('-3');
        expect(simple(nombreSigne(0))).toBe('0');
        expect(simple(nombreSigne(-1234))).toBe('-1 234');
        expect(nombreSigne(null)).toBe('—');
        expect(nombreSigne(undefined)).toBe('—');
    });

    it('écrit les dates, sans décalage de jour', () => {
        expect(date('2026-11-01')).toBe('01/11/2026');
        expect(date('2026-11-24T23:30:00')).toBe('24/11/2026');
        expect(dateHeure('2026-11-24T08:05:00')).toBe('24/11/2026 08:05');
    });

    it('montre un tiret quand il n’y a rien', () => {
        for (const vide of [null, undefined, '']) {
            expect([montant(vide), nombre(vide), date(vide), dateHeure(vide)]).toEqual(['—', '—', '—', '—']);
        }
    });

    it('écrit les taux comme le classeur Excel : fraction donnée, une décimale', () => {
        expect(simple(pourcent(0.125))).toBe('12,5 %');
        expect(simple(pourcent(1))).toBe('100,0 %');
        expect(simple(decimal(2.345))).toBe('2,3');
        expect(pourcent(null)).toBe('—');
    });

    it('écrit un taux déjà donné en %, comme les messages du serveur', () => {
        expect(simple(pourcentage(16.9))).toBe('16,90 %');
        expect(simple(pourcentage(34.6712))).toBe('34,67 %');
        expect(simple(pourcentage(33, 0))).toBe('33 %');
        expect(simple(pourcentage(12, 1))).toBe('12,0 %');
        expect(pourcentage(null)).toBe('—');
    });

    it('écrit les bornes d’un produit de prêt : montants, durées, taux', () => {
        expect(simple(fourchette(100000, 2000000))).toBe('100 000 FCFA à 2 000 000 FCFA');
        expect(simple(fourchette(100000, null))).toBe('dès 100 000 FCFA');
        expect(simple(fourchette(null, 500000))).toBe('jusqu’à 500 000 FCFA');
        expect(fourchette(null, null)).toBe('—');
        expect(duree(6, 36)).toBe('6 à 36 mois');
        expect(duree(12, 12)).toBe('12 mois');
        expect(duree(6, null)).toBe('dès 6 mois');
        expect(duree(null, 24)).toBe('jusqu’à 24 mois');
        expect(simple(taux(12))).toBe('12 %');
        expect(simple(taux(9.5))).toBe('9,5 %');
        expect(taux(null)).toBe('—');
    });

    it('met en forme une valeur d’indicateur selon son format', () => {
        expect(simple(valeurIndicateur(1500, 'MONTANT'))).toBe('1 500 FCFA');
        expect(simple(valeurIndicateur(0.5, 'POURCENT'))).toBe('50,0 %');
        expect(simple(valeurIndicateur(1234, 'ENTIER'))).toBe('1 234');
        expect(valeurIndicateur('2026-11-24', 'DATE')).toBe('24/11/2026');
        expect(valeurIndicateur('10 h - 11 h', 'TEXTE')).toBe('10 h - 11 h');
        expect(valeurIndicateur(null, 'TEXTE')).toBe('—');
    });
});
