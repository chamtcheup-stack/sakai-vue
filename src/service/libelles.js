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

// Le direct (useDirect)
const DIRECTS = {
    connexion: { libelle: 'Direct : connexion…', niveau: 'attention' },
    ouverte: { libelle: 'En direct', niveau: 'bon' },
    coupee: { libelle: 'Direct coupé, reconnexion…', niveau: 'serieux' },
    arretee: { libelle: 'Direct arrêté', niveau: 'critique' }
};
export const etatDirect = (code) => DIRECTS[code] ?? null;
