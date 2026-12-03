import { describe, expect, it } from 'vitest';
import { bilan, etatEcheance, joursDeRetard, regrouperParPret, resteEcheance, TRANCHES, trancheRetard } from './recouvrement';

// Le 3 décembre 2026, l'après-midi : l'heure ne compte pas, seul le jour compte
const AUJOURDHUI = new Date(2026, 11, 3, 15, 30);

describe('tranches de retard', () => {
    it('reprend les cinq tranches du classeur Excel', () => {
        expect(TRANCHES).toEqual(['1 à 30 jours', '31 à 60 jours', '61 à 90 jours', '91 à 180 jours', 'Plus de 180 jours']);
    });

    it.each([
        [1, '1 à 30 jours'],
        [30, '1 à 30 jours'],
        [31, '31 à 60 jours'],
        [60, '31 à 60 jours'],
        [61, '61 à 90 jours'],
        [90, '61 à 90 jours'],
        [91, '91 à 180 jours'],
        [180, '91 à 180 jours'],
        [181, 'Plus de 180 jours']
    ])('%i jours : %s', (jours, tranche) => {
        expect(trancheRetard(jours)).toBe(tranche);
    });

    it('n’a pas de tranche sans retard', () => {
        expect(trancheRetard(0)).toBeNull();
        expect(trancheRetard(-3)).toBeNull();
        expect(trancheRetard(null)).toBeNull();
    });
});

describe('jours de retard et état d’une échéance', () => {
    it('compte des jours entiers entre dates locales', () => {
        expect(joursDeRetard('2026-12-02', AUJOURDHUI)).toBe(1);
        expect(joursDeRetard('2026-12-03', AUJOURDHUI)).toBe(0);
        expect(joursDeRetard('2026-12-10', AUJOURDHUI)).toBe(-7);
        expect(joursDeRetard('2026-09-04', AUJOURDHUI)).toBe(90);
        expect(joursDeRetard('2026-03-01', AUJOURDHUI)).toBe(277);
    });

    it('une échéance non payée datée d’avant aujourd’hui est en retard, quel que soit son statut enregistré', () => {
        expect(etatEcheance({ dateEcheance: '2026-12-02', statutPaiement: 'A_VENIR' }, AUJOURDHUI)).toBe('EN_RETARD');
        expect(etatEcheance({ dateEcheance: '2026-11-02', statutPaiement: 'EN_RETARD' }, AUJOURDHUI)).toBe('EN_RETARD');
        expect(etatEcheance({ dateEcheance: '2026-12-03', statutPaiement: 'A_VENIR' }, AUJOURDHUI)).toBe('A_VENIR');
        expect(etatEcheance({ dateEcheance: '2026-11-02', statutPaiement: 'PAYEE' }, AUJOURDHUI)).toBe('PAYEE');
    });

    it('le reste dû retire l’acompte, sans descendre sous zéro', () => {
        expect(resteEcheance({ montantDu: 34510, montantPaye: 10000, statutPaiement: 'EN_RETARD' })).toBe(24510);
        expect(resteEcheance({ montantDu: 34509.68, montantPaye: null, statutPaiement: 'A_VENIR' })).toBe(34509.68);
        expect(resteEcheance({ montantDu: 34510, montantPaye: 40000, statutPaiement: 'A_VENIR' })).toBe(0);
        expect(resteEcheance({ montantDu: 34510, montantPaye: 34510, statutPaiement: 'PAYEE' })).toBe(0);
        expect(resteEcheance({ montantDu: 34510, montantPaye: null, statutPaiement: 'PAYEE' })).toBe(0);
    });
});

describe('dossiers d’impayés', () => {
    const JEANNE = [7, 'Mballa Jeanne'];
    const KRIBI = [8, 'Kribi Bois SARL'];
    const echeance = (idEcheance, idPret, dateEcheance, montantDu, montantPaye, [idClient, nomClient], statutPaiement = 'EN_RETARD') => ({
        idEcheance,
        numeroEcheance: idEcheance,
        dateEcheance,
        montantDu,
        montantPaye,
        statutPaiement,
        idPret,
        numeroPret: `PRT-2026-00000${idPret}`,
        idClient,
        nomClient
    });
    const ECHEANCES = [
        echeance(11, 1, '2026-11-15', 34510, 10000, JEANNE),
        echeance(10, 1, '2026-10-15', 34510, null, JEANNE),
        echeance(20, 2, '2026-11-28', 88849, null, KRIBI),
        echeance(30, 3, '2026-05-01', 50000, null, JEANNE),
        echeance(31, 3, '2026-12-20', 50000, null, JEANNE, 'A_VENIR'),
        echeance(40, 4, '2026-09-01', 20000, 20000, KRIBI, 'PAYEE')
    ];

    it('regroupe les échéances en retard par prêt, le plus long retard d’abord', () => {
        const dossiers = regrouperParPret(ECHEANCES, AUJOURDHUI);
        expect(dossiers.map((d) => [d.idPret, d.jours, d.tranche])).toEqual([
            [3, 216, 'Plus de 180 jours'],
            [1, 49, '31 à 60 jours'],
            [2, 5, '1 à 30 jours']
        ]);
        const premier = dossiers[1];
        expect(premier).toMatchObject({ numeroPret: 'PRT-2026-000001', idClient: 7, nomClient: 'Mballa Jeanne', nombre: 2, montant: 34510 + 24510, plusAncienne: '2026-10-15' });
        expect(premier.echeances.map((e) => e.idEcheance)).toEqual([10, 11]);
        expect(dossiers[0]).toMatchObject({ nombre: 1, montant: 50000 });
    });

    it('fait le bilan : montant, prêts, clients distincts et les cinq tranches, même vides', () => {
        const resultat = bilan(regrouperParPret(ECHEANCES, AUJOURDHUI));
        expect(resultat).toMatchObject({ montant: 59020 + 88849 + 50000, prets: 3, clients: 2 });
        expect(resultat.parTranche).toEqual([
            { tranche: '1 à 30 jours', prets: 1, montant: 88849 },
            { tranche: '31 à 60 jours', prets: 1, montant: 59020 },
            { tranche: '61 à 90 jours', prets: 0, montant: 0 },
            { tranche: '91 à 180 jours', prets: 0, montant: 0 },
            { tranche: 'Plus de 180 jours', prets: 1, montant: 50000 }
        ]);
    });

    it('un bilan sans impayé a ses cinq tranches à zéro', () => {
        const resultat = bilan(regrouperParPret([], AUJOURDHUI));
        expect(resultat).toMatchObject({ montant: 0, prets: 0, clients: 0 });
        expect(resultat.parTranche.map((t) => [t.prets, t.montant])).toEqual(TRANCHES.map(() => [0, 0]));
    });
});
