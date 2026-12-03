import { describe, expect, it } from 'vitest';
import { CANAUX_RELANCE, canalRelance, etatPromesse, RESULTATS_RELANCE, resultatRelance, statutDemande, statutEcheance, statutPret, STATUTS_DEMANDE_PROPOSES, STATUTS_PRET_PROPOSES } from './libelles';

describe('libellés du crédit', () => {
    it('écrit les statuts des demandes de prêt en clair', () => {
        expect(statutDemande('EN_ATTENTE')).toEqual({ libelle: 'En attente', niveau: 'attention' });
        expect(statutDemande('VALIDE')).toEqual({ libelle: 'Accordée', niveau: 'bon' });
        expect(statutDemande('REFUSEE')).toEqual({ libelle: 'Refusée', niveau: 'neutre' });
        expect(statutDemande('ANNULEE')).toEqual({ libelle: 'Annulée', niveau: 'neutre' });
        expect(statutDemande('ARCHIVEE')).toEqual({ libelle: 'ARCHIVEE', niveau: 'neutre' });
        // Une ancienne demande sans statut enregistré est en attente (règle de PretService.octroyerDepuisDemande)
        expect(statutDemande(null)).toEqual({ libelle: 'En attente', niveau: 'attention' });
        expect(STATUTS_DEMANDE_PROPOSES.map((s) => s.valeur)).toEqual(['EN_ATTENTE', 'VALIDE', 'REFUSEE', 'ANNULEE']);
    });

    it('un prêt sans statut est en cours', () => {
        expect(statutPret('ACTIF')).toEqual({ libelle: 'En cours', niveau: 'info' });
        expect(statutPret(null)).toEqual({ libelle: 'En cours', niveau: 'info' });
        expect(statutPret('REMBOURSE')).toEqual({ libelle: 'Remboursé', niveau: 'bon' });
        expect(STATUTS_PRET_PROPOSES).toEqual([
            { valeur: 'ACTIF', libelle: 'En cours' },
            { valeur: 'REMBOURSE', libelle: 'Remboursé' }
        ]);
    });

    it('écrit l’état des échéances', () => {
        expect(statutEcheance('A_VENIR')).toEqual({ libelle: 'À venir', niveau: 'neutre' });
        expect(statutEcheance('EN_RETARD')).toEqual({ libelle: 'En retard', niveau: 'critique' });
        expect(statutEcheance('PAYEE')).toEqual({ libelle: 'Payée', niveau: 'bon' });
    });

    it('écrit les relances : canal, résultat et état de la promesse', () => {
        expect(canalRelance('APPEL')).toBe('Appel');
        expect(canalRelance('SMS')).toBe('SMS');
        expect(canalRelance('VISITE')).toBe('Visite');
        expect(canalRelance('COURRIER')).toBe('Courrier');
        expect(resultatRelance('JOINT')).toBe('Client joint');
        expect(resultatRelance('INJOIGNABLE')).toBe('Injoignable');
        expect(resultatRelance('PROMESSE')).toBe('Promesse de paiement');
        expect(resultatRelance('REFUS')).toBe('Refus de payer');
        expect(resultatRelance('AUTRE')).toBe('AUTRE');
        expect(etatPromesse('A_VENIR')).toEqual({ libelle: 'Promesse à venir', niveau: 'info' });
        expect(etatPromesse('TENUE')).toEqual({ libelle: 'Promesse tenue', niveau: 'bon' });
        expect(etatPromesse('NON_TENUE')).toEqual({ libelle: 'Promesse non tenue', niveau: 'critique' });
        // Les listes du formulaire, dans l'ordre du serveur (RelanceService.CANAUX et RESULTATS)
        expect(CANAUX_RELANCE.map((c) => c.valeur)).toEqual(['APPEL', 'SMS', 'VISITE', 'COURRIER']);
        expect(RESULTATS_RELANCE).toEqual([
            { valeur: 'JOINT', libelle: 'Client joint' },
            { valeur: 'INJOIGNABLE', libelle: 'Injoignable' },
            { valeur: 'PROMESSE', libelle: 'Promesse de paiement' },
            { valeur: 'REFUS', libelle: 'Refus de payer' }
        ]);
    });
});
