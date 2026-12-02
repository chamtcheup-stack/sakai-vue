/**
 * Le plan du site : deux pages pour le personnel, en plus de la connexion (choix validé le 2026-11-28).
 *
 * Chaque page dit quelles permissions l'ouvrent (une seule suffit) : ce sont celles du serveur, reçues par GET /api/moi
 * (classe UtilisateurAutorise). Le menu ne peut donc pas promettre plus que ce que le serveur permet. La première page
 * permise est la page d'accueil de l'utilisateur : la supervision pour l'administrateur, la SCE pour les autres.
 */
export const ROLES = {
    ROLE_ADMIN: 'Administration',
    ROLE_ENGAGEMENTS: 'Engagements',
    ROLE_FINANCES: 'Finances et comptabilité',
    ROLE_SECRETARIAT: 'Secrétariat général',
    ROLE_COMMUNICATION: 'Communication et marketing',
    ROLE_CLIENT: 'Client',
    ROLE_SYSTEME: 'Compte technique'
};

/** Les rôles que l'on peut donner à un compte du personnel : ceux de la table des droits du serveur. */
export const ROLES_PERSONNEL = ['ROLE_ADMIN', 'ROLE_ENGAGEMENTS', 'ROLE_FINANCES', 'ROLE_SECRETARIAT', 'ROLE_COMMUNICATION'];

export const libelleRole = (role) => ROLES[role] ?? role ?? '—';

export const PAGES = [
    {
        nom: 'supervision',
        chemin: '/supervision',
        titre: 'Supervision',
        icone: 'pi pi-desktop',
        droits: ['CONSULTER_MIGRATION'],
        resume: 'Migration vers le cloud, journal des opérations, alertes techniques, comptes du personnel et connexions.'
    },
    {
        nom: 'sce',
        chemin: '/sce',
        titre: 'La SCE',
        icone: 'pi pi-building-columns',
        droits: [],
        resume: 'Agences, produits de prêt et chiffres de l’activité.'
    }
];

/** Les pages que cet utilisateur peut ouvrir, dans l'ordre du menu. */
export const pagesPour = (peut) => PAGES.filter((page) => peut(...page.droits));

/** Sa page d'accueil : la première qu'il peut ouvrir. */
export const pageDAccueil = (peut) => pagesPour(peut)[0] ?? PAGES[PAGES.length - 1];
