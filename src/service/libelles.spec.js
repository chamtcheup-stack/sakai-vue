import { describe, expect, it } from 'vitest';
import {
    actionJournalModele,
    algorithmeModele,
    canalRelance,
    CANAUX_RELANCE,
    CHAMPS_A_TROUVER,
    etatControle,
    etatPiece,
    etatPromesse,
    libelleChamp,
    resultatRelance,
    RESULTATS_RELANCE,
    statutDemande,
    statutDocument,
    statutEcheance,
    statutModele,
    statutPret,
    STATUTS_DEMANDE_PROPOSES,
    STATUTS_DOCUMENT_PROPOSES,
    STATUTS_MODELE_PROPOSES,
    STATUTS_PRET_PROPOSES,
    typeOperation,
    TYPES_GARANTIE,
    TYPES_MODELE_PROPOSES
} from './libelles';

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

    it('propose les types de garantie courants, dans l’ordre', () => {
        expect(TYPES_GARANTIE).toEqual(['Hypothèque', 'Caution personnelle', 'Nantissement de compte', 'Gage de véhicule', 'Assurance décès-invalidité']);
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

describe('libellés des documents', () => {
    it('écrit les statuts des documents en clair', () => {
        expect(statutDocument('EN_LECTURE')).toEqual({ libelle: 'Lecture en cours', niveau: 'info' });
        expect(statutDocument('EN_ATTENTE')).toEqual({ libelle: 'En attente', niveau: 'attention' });
        expect(statutDocument('INCOMPLET')).toEqual({ libelle: 'Incomplet', niveau: 'serieux' });
        expect(statutDocument('ECHEC_LECTURE')).toEqual({ libelle: 'Illisible', niveau: 'critique' });
        expect(statutDocument('VALIDE')).toEqual({ libelle: 'Validé', niveau: 'bon' });
        expect(statutDocument('REJETE')).toEqual({ libelle: 'Rejeté', niveau: 'neutre' });
        expect(statutDocument('ARCHIVE')).toEqual({ libelle: 'ARCHIVE', niveau: 'neutre' });
        expect(statutDocument(null)).toEqual({ libelle: 'En attente', niveau: 'attention' });
        expect(STATUTS_DOCUMENT_PROPOSES.map((s) => s.valeur)).toEqual(['A_VERIFIER', 'EN_LECTURE', 'EN_ATTENTE', 'INCOMPLET', 'ECHEC_LECTURE', 'VALIDE', 'REJETE', 'TOUS']);
        expect(STATUTS_DOCUMENT_PROPOSES[0]).toEqual({ valeur: 'A_VERIFIER', libelle: 'À vérifier' });
        expect(STATUTS_DOCUMENT_PROPOSES.at(-1)).toEqual({ valeur: 'TOUS', libelle: 'Tous' });
    });

    it('nomme le contrôle avec la fiche et les champs lus', () => {
        expect(etatControle('CONCORDE')).toEqual({ libelle: 'Concorde', niveau: 'bon' });
        expect(etatControle('DIFFERE')).toEqual({ libelle: 'Diffère', niveau: 'critique' });
        expect(etatControle('NON_LU')).toEqual({ libelle: 'Non lu', niveau: 'neutre' });
        expect(etatControle('A_VERIFIER')).toEqual({ libelle: 'À vérifier à l’œil', niveau: 'attention' });
        expect(['nom', 'prenom', 'montant', 'date', 'date_naissance', 'typeDocument', 'numerocni'].map(libelleChamp)).toEqual(['Nom', 'Prénom', 'Montant', 'Date', 'Date de naissance', 'Type de document', 'numerocni']);
        expect(CHAMPS_A_TROUVER).toEqual([
            { valeur: 'nom', libelle: 'Nom' },
            { valeur: 'prenom', libelle: 'Prénom' },
            { valeur: 'montant', libelle: 'Montant' },
            { valeur: 'date', libelle: 'Date' },
            { valeur: 'date_naissance', libelle: 'Date de naissance' },
            { valeur: 'date_expiration', libelle: 'Date d’expiration' },
            { valeur: 'salaire_net', libelle: 'Salaire net' }
        ]);
    });
});

describe('libellés des modèles de fraude', () => {
    it('écrit les statuts des modèles en clair', () => {
        expect(statutModele('CANDIDAT')).toEqual({ libelle: 'Candidat', niveau: 'attention' });
        expect(statutModele('ACTIF')).toEqual({ libelle: 'Actif', niveau: 'bon' });
        expect(statutModele('RETIRE')).toEqual({ libelle: 'Retiré', niveau: 'neutre' });
        expect(statutModele('REJETE')).toEqual({ libelle: 'Rejeté', niveau: 'neutre' });
        expect(statutModele('ARCHIVE')).toEqual({ libelle: 'ARCHIVE', niveau: 'neutre' });
    });

    it('propose les filtres du registre, « Tous » d’abord', () => {
        expect(STATUTS_MODELE_PROPOSES).toEqual([
            { valeur: 'TOUS', libelle: 'Tous' },
            { valeur: 'CANDIDAT', libelle: 'Candidats' },
            { valeur: 'ACTIF', libelle: 'Actifs' },
            { valeur: 'RETIRE', libelle: 'Retirés' },
            { valeur: 'REJETE', libelle: 'Rejetés' }
        ]);
        expect(TYPES_MODELE_PROPOSES).toEqual([
            { valeur: 'TOUS', libelle: 'Tous' },
            { valeur: 'ANOMALIE', libelle: 'Détecteur d’anomalies' },
            { valeur: 'SUPERVISE', libelle: 'Modèle supervisé' }
        ]);
    });

    it('nomme les algorithmes et les actions du journal', () => {
        expect(algorithmeModele('IsolationForest')).toBe('Forêt d’isolement');
        expect(algorithmeModele('HistGradientBoostingClassifier')).toBe('Gradient boosting');
        expect(algorithmeModele('RandomForestClassifier')).toBe('RandomForestClassifier');
        expect(algorithmeModele(null)).toBe('—');
        expect(['ENTRAINEMENT', 'ACTIVATION', 'REMPLACEMENT', 'RETRAIT', 'REJET', 'AUTRE'].map(actionJournalModele)).toEqual(['Entraînement', 'Activation', 'Remplacement', 'Retrait', 'Rejet', 'AUTRE']);
    });
});

describe('pièces exigées (2026-12-18)', () => {
    it('écrit l’état d’une pièce en clair', () => {
        expect(etatPiece('VALIDEE')).toEqual({ libelle: 'Validée', niveau: 'bon' });
        expect(etatPiece('EN_VERIFICATION')).toEqual({ libelle: 'En vérification', niveau: 'attention' });
        expect(etatPiece('EXPIREE')).toEqual({ libelle: 'Expirée', niveau: 'critique' });
        expect(etatPiece('REJETEE')).toEqual({ libelle: 'Rejetée', niveau: 'critique' });
        expect(etatPiece('MANQUANTE')).toEqual({ libelle: 'Manquante', niveau: 'serieux' });
    });
});

describe('journal des opérations (2026-12-23)', () => {
    it('nomme l’échec de connexion à la base locale', () => {
        expect(typeOperation('CONNEXION_SOURCE')).toBe('Connexion à la base locale');
    });
});
