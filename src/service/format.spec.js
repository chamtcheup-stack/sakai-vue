import { describe, expect, it } from 'vitest';
import { date, dateHeure, montant, nombre } from './format';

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

    it('écrit les nombres', () => {
        expect(simple(nombre(12345))).toBe('12 345');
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
});
