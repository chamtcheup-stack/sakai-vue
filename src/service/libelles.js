/**
 * Les codes du serveur, en français lisible, avec le niveau d'état à afficher (Statut.vue). Un code inconnu s'affiche tel
 * quel : un nouveau code du serveur reste visible au lieu de disparaître.
 */
const lire = (table, code) => table[code] ?? { libelle: code ?? '—', niveau: 'neutre' };

// Migration (MigrationService, JournalService)
const STATUTS_MIGRATION = {
    TERMINE: { libelle: 'Terminé', niveau: 'bon' },
    EN_COURS: { libelle: 'En cours', niveau: 'attention' },
    ERREUR: { libelle: 'Erreur', niveau: 'critique' }
};
export const statutMigration = (code) => lire(STATUTS_MIGRATION, code);

const OPERATIONS = {
    VERIFICATION_MIGRATION: 'Vérification de la migration',
    CONNEXION_CLOUD: 'Connexion à la base cloud',
    CONNEXION_SOURCE: 'Connexion à la base locale',
    DETECTION_ANOMALIES: 'Détection des documents peu fiables',
    TRAITEMENT_ALERTES: 'Traitement des alertes'
};
export const typeOperation = (code) => OPERATIONS[code] ?? code ?? '—';

// Alertes techniques (AlerteService)
const ALERTES = {
    document_suspect: 'Document peu fiable',
    migration_erreur: 'Erreur de migration',
    extraction_echouee: 'Lecture de document échouée'
};
export const typeAlerte = (code) => ALERTES[code] ?? code ?? '—';

// Journal des connexions (JournalConnexionService)
const RESULTATS = {
    REUSSIE: { libelle: 'Réussie', niveau: 'bon' },
    ECHEC: { libelle: 'Échec', niveau: 'attention' },
    BLOQUEE: { libelle: 'Bloquée', niveau: 'critique' }
};
export const resultatConnexion = (code) => lire(RESULTATS, code);

const ESPACES = { DASHBOARD: 'Personnel', CLIENT: 'Client' };
export const espaceConnexion = (code) => ESPACES[code] ?? code ?? '—';

// Liaison avec le service d'apprentissage (EtatConnexionMl)
const LIAISONS = {
    CONNECTEE: { libelle: 'Ouverte', niveau: 'bon' },
    CONNEXION: { libelle: 'Ouverture en cours', niveau: 'attention' },
    COUPEE: { libelle: 'Coupée', niveau: 'critique' },
    DESACTIVEE: { libelle: 'Désactivée', niveau: 'neutre' },
    ARRETEE: { libelle: 'Arrêtée', niveau: 'neutre' }
};
export const etatLiaison = (code) => lire(LIAISONS, code);

// Indicateurs de l'activité (RapportAnalyses.Etat)
const ETATS_INDICATEUR = {
    BON: { libelle: 'Bon', niveau: 'bon' },
    ATTENTION: { libelle: 'À surveiller', niveau: 'attention' },
    ALERTE: { libelle: 'Alerte', niveau: 'critique' }
};
/** null pour INFO : un indicateur purement informatif n'a pas d'état à montrer. */
export const etatIndicateur = (code) => ETATS_INDICATEUR[code] ?? null;

// Comptes (CompteService) : un compte sans statut enregistré est actif
const STATUTS_COMPTE = {
    ACTIF: { libelle: 'Actif', niveau: 'bon' },
    BLOQUE: { libelle: 'Bloqué', niveau: 'critique' },
    FERME: { libelle: 'Fermé', niveau: 'neutre' }
};
export const statutCompte = (code) => lire(STATUTS_COMPTE, code ? code.toUpperCase() : 'ACTIF');
/** Les statuts, pour un filtre : { valeur, libelle }. */
export const STATUTS_COMPTE_PROPOSES = Object.entries(STATUTS_COMPTE).map(([valeur, { libelle }]) => ({ valeur, libelle }));
/** Les types de compte proposés (ceux des comptes déjà en base : ImportMockaroo, DonneesDemonstration). */
export const TYPES_COMPTE = ['Courant', 'Épargne'];

// Opérations (TransactionService)
const STATUTS_OPERATION = {
    VALIDEE: { libelle: 'Validée', niveau: 'bon' },
    ANNULEE: { libelle: 'Annulée', niveau: 'neutre' }
};
export const statutOperation = (code) => lire(STATUTS_OPERATION, code);

const SENS = { DEBIT: 'Débit', CREDIT: 'Crédit' };
export const sensOperation = (code) => SENS[code] ?? code ?? '—';

// Demandes de prêt (DemandePretService) : une ancienne demande sans statut enregistré est en attente
const STATUTS_DEMANDE = {
    EN_ATTENTE: { libelle: 'En attente', niveau: 'attention' },
    VALIDE: { libelle: 'Accordée', niveau: 'bon' },
    REFUSEE: { libelle: 'Refusée', niveau: 'neutre' },
    ANNULEE: { libelle: 'Annulée', niveau: 'neutre' }
};
export const statutDemande = (code) => lire(STATUTS_DEMANDE, code || 'EN_ATTENTE');
export const STATUTS_DEMANDE_PROPOSES = Object.entries(STATUTS_DEMANDE).map(([valeur, { libelle }]) => ({ valeur, libelle }));

// Prêts (PretService) : un prêt sans statut enregistré est en cours
const STATUTS_PRET = {
    ACTIF: { libelle: 'En cours', niveau: 'info' },
    REMBOURSE: { libelle: 'Remboursé', niveau: 'bon' }
};
export const statutPret = (code) => lire(STATUTS_PRET, code ? code.toUpperCase() : 'ACTIF');
export const STATUTS_PRET_PROPOSES = Object.entries(STATUTS_PRET).map(([valeur, { libelle }]) => ({ valeur, libelle }));

// Garanties d'un prêt : les types courants, proposés en suggestion (le type reste un texte libre)
export const TYPES_GARANTIE = ['Hypothèque', 'Caution personnelle', 'Nantissement de compte', 'Gage de véhicule', 'Assurance décès-invalidité'];

// Échéances (EcheanceService ; l'état se calcule avec etatEcheance de recouvrement.js)
const STATUTS_ECHEANCE = {
    A_VENIR: { libelle: 'À venir', niveau: 'neutre' },
    EN_RETARD: { libelle: 'En retard', niveau: 'critique' },
    PAYEE: { libelle: 'Payée', niveau: 'bon' }
};
export const statutEcheance = (code) => lire(STATUTS_ECHEANCE, code);

// Relances des impayés (RelanceService) ; l'état de la promesse est calculé par le serveur (RelanceService.etatPromesse)
const CANAUX_DE_RELANCE = { APPEL: 'Appel', SMS: 'SMS', VISITE: 'Visite', COURRIER: 'Courrier' };
export const canalRelance = (code) => CANAUX_DE_RELANCE[code] ?? code ?? '—';
/** Les canaux, dans l'ordre du serveur (RelanceService.CANAUX) : { valeur, libelle }. */
export const CANAUX_RELANCE = Object.entries(CANAUX_DE_RELANCE).map(([valeur, libelle]) => ({ valeur, libelle }));

const RESULTATS_DE_RELANCE = {
    JOINT: 'Client joint',
    INJOIGNABLE: 'Injoignable',
    PROMESSE: 'Promesse de paiement',
    REFUS: 'Refus de payer'
};
export const resultatRelance = (code) => RESULTATS_DE_RELANCE[code] ?? code ?? '—';
/** Les résultats, dans l'ordre du serveur (RelanceService.RESULTATS) : { valeur, libelle }. */
export const RESULTATS_RELANCE = Object.entries(RESULTATS_DE_RELANCE).map(([valeur, libelle]) => ({ valeur, libelle }));

const ETATS_PROMESSE = {
    A_VENIR: { libelle: 'Promesse à venir', niveau: 'info' },
    TENUE: { libelle: 'Promesse tenue', niveau: 'bon' },
    NON_TENUE: { libelle: 'Promesse non tenue', niveau: 'critique' }
};
export const etatPromesse = (code) => lire(ETATS_PROMESSE, code);

// Documents (DocumentService) : un document sans statut enregistré est en attente
const STATUTS_DOCUMENT = {
    // La lecture se fait en arrière-plan depuis le 2026-12-18 : pas encore de décision possible
    EN_LECTURE: { libelle: 'Lecture en cours', niveau: 'info' },
    EN_ATTENTE: { libelle: 'En attente', niveau: 'attention' },
    INCOMPLET: { libelle: 'Incomplet', niveau: 'serieux' },
    ECHEC_LECTURE: { libelle: 'Illisible', niveau: 'critique' },
    VALIDE: { libelle: 'Validé', niveau: 'bon' },
    REJETE: { libelle: 'Rejeté', niveau: 'neutre' }
};
export const statutDocument = (code) => lire(STATUTS_DOCUMENT, code || 'EN_ATTENTE');
/** Le filtre de la page Documents : « À vérifier » (ni validé ni rejeté), chaque statut, puis « Tous ». */
export const STATUTS_DOCUMENT_PROPOSES = [{ valeur: 'A_VERIFIER', libelle: 'À vérifier' }, ...Object.entries(STATUTS_DOCUMENT).map(([valeur, { libelle }]) => ({ valeur, libelle })), { valeur: 'TOUS', libelle: 'Tous' }];

// Contrôle des champs lus avec la fiche du client (documents.js, controleClient)
const ETATS_CONTROLE = {
    CONCORDE: { libelle: 'Concorde', niveau: 'bon' },
    DIFFERE: { libelle: 'Diffère', niveau: 'critique' },
    NON_LU: { libelle: 'Non lu', niveau: 'neutre' },
    A_VERIFIER: { libelle: 'À vérifier à l’œil', niveau: 'attention' }
};
export const etatControle = (code) => lire(ETATS_CONTROLE, code);

// Pièces exigées par le produit d'une demande (PiecesExigeesService, 2026-12-18)
const ETATS_PIECE = {
    VALIDEE: { libelle: 'Validée', niveau: 'bon' },
    EN_VERIFICATION: { libelle: 'En vérification', niveau: 'attention' },
    EXPIREE: { libelle: 'Expirée', niveau: 'critique' },
    REJETEE: { libelle: 'Rejetée', niveau: 'critique' },
    MANQUANTE: { libelle: 'Manquante', niveau: 'serieux' }
};
export const etatPiece = (code) => lire(ETATS_PIECE, code);

// Champs lus sur un document (ExtracteurChamps) ; un champ imprévu garde son libellé nettoyé
const CHAMPS_LUS = { nom: 'Nom', prenom: 'Prénom', montant: 'Montant', date: 'Date', date_naissance: 'Date de naissance', date_expiration: 'Date d’expiration', salaire_net: 'Salaire net', typeDocument: 'Type de document' };
export const libelleChamp = (cle) => CHAMPS_LUS[cle] ?? cle;
/** Les champs qu'un dépôt peut exiger (paramètre « requis »). */
export const CHAMPS_A_TROUVER = ['nom', 'prenom', 'montant', 'date', 'date_naissance', 'date_expiration', 'salaire_net'].map((valeur) => ({ valeur, libelle: CHAMPS_LUS[valeur] }));

// Fraude (ReglesFraude, AlerteFraude, DecisionHybride)
const NIVEAUX_RISQUE = {
    ELEVE: { libelle: 'Élevé', niveau: 'critique' },
    MOYEN: { libelle: 'Moyen', niveau: 'attention' }
};
export const niveauRisque = (code) => lire(NIVEAUX_RISQUE, code);

const STATUTS_ALERTE = {
    Nouvelle: { libelle: 'Nouvelle', niveau: 'attention' },
    'En revue': { libelle: 'En revue', niveau: 'info' },
    Confirmée: { libelle: 'Fraude confirmée', niveau: 'critique' },
    'Faux positif': { libelle: 'Faux positif', niveau: 'bon' }
};
export const statutAlerte = (code) => lire(STATUTS_ALERTE, code);

const ORIGINES = { REGLES: 'Règles', ML: 'Modèle', 'REGLES+ML': 'Règles et modèle' };
export const origineDetection = (code) => ORIGINES[code] ?? code ?? '—';

const MODELES = { ANOMALIE: 'Détecteur d’anomalies', SUPERVISE: 'Modèle supervisé' };
export const typeModele = (code) => MODELES[code] ?? code ?? '—';
export const TYPES_MODELE_PROPOSES = [{ valeur: 'TOUS', libelle: 'Tous' }, ...Object.entries(MODELES).map(([valeur, libelle]) => ({ valeur, libelle }))];

// Modèles de fraude du service d'apprentissage (registre)
const STATUTS_MODELE = {
    CANDIDAT: { libelle: 'Candidat', niveau: 'attention' },
    ACTIF: { libelle: 'Actif', niveau: 'bon' },
    RETIRE: { libelle: 'Retiré', niveau: 'neutre' },
    REJETE: { libelle: 'Rejeté', niveau: 'neutre' }
};
export const statutModele = (code) => lire(STATUTS_MODELE, code);
export const STATUTS_MODELE_PROPOSES = [
    { valeur: 'TOUS', libelle: 'Tous' },
    { valeur: 'CANDIDAT', libelle: 'Candidats' },
    { valeur: 'ACTIF', libelle: 'Actifs' },
    { valeur: 'RETIRE', libelle: 'Retirés' },
    { valeur: 'REJETE', libelle: 'Rejetés' }
];

const ALGORITHMES = { IsolationForest: 'Forêt d’isolement', HistGradientBoostingClassifier: 'Gradient boosting' };
export const algorithmeModele = (nom) => ALGORITHMES[nom] ?? nom ?? '—';

const ACTIONS_JOURNAL_MODELE = { ENTRAINEMENT: 'Entraînement', ACTIVATION: 'Activation', REMPLACEMENT: 'Remplacement', RETRAIT: 'Retrait', REJET: 'Rejet' };
export const actionJournalModele = (code) => ACTIONS_JOURNAL_MODELE[code] ?? code ?? '—';

// Le direct (useDirect)
const DIRECTS = {
    connexion: { libelle: 'Direct : connexion…', niveau: 'attention' },
    ouverte: { libelle: 'En direct', niveau: 'bon' },
    coupee: { libelle: 'Direct coupé, reconnexion…', niveau: 'serieux' },
    arretee: { libelle: 'Direct arrêté', niveau: 'critique' }
};
export const etatDirect = (code) => DIRECTS[code] ?? null;
