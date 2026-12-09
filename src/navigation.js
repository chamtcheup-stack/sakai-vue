/**
 * Le plan du site du personnel, en plus de la connexion : deux tableaux de bord (choix validé le 2026-11-28) et les
 * modèles de fraude (2026-12-08), les pages de la banque au quotidien (2026-12-03, documents le 2026-12-04) et trois
 * pages du crédit (conceptions du 2026-12-03).
 *
 * Chaque page dit quelles permissions l'ouvrent (une seule suffit) : ce sont celles du serveur, reçues par GET /api/moi
 * (classe UtilisateurAutorise). Le menu ne peut donc pas promettre plus que ce que le serveur permet.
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

/** Les sections du menu, dans leur ordre. */
export const SECTIONS = [
    { code: 'tableaux', titre: 'Tableaux de bord' },
    { code: 'quotidien', titre: 'Banque au quotidien' },
    { code: 'credit', titre: 'Crédit' }
];

export const PAGES = [
    {
        nom: 'supervision',
        chemin: '/supervision',
        titre: 'Supervision',
        icone: 'pi pi-desktop',
        droits: ['CONSULTER_MIGRATION'],
        section: 'tableaux',
        resume: 'Migration vers le cloud, journal des opérations, alertes techniques, comptes du personnel et connexions.'
    },
    {
        nom: 'modeles',
        chemin: '/modeles-fraude',
        titre: 'Modèles de fraude',
        icone: 'pi pi-microchip-ai',
        droits: ['GERER_MODELES'],
        section: 'tableaux',
        resume: 'Apprentissage de la fraude : entraînement, activation à quatre yeux, retrait et surveillance.'
    },
    {
        nom: 'sce',
        chemin: '/sce',
        titre: 'La SCE',
        icone: 'pi pi-building-columns',
        droits: [],
        section: 'tableaux',
        resume: 'Agences, produits de prêt et chiffres de l’activité.'
    },
    {
        nom: 'clients',
        chemin: '/clients',
        titre: 'Clients',
        icone: 'pi pi-users',
        droits: ['CONSULTER_CLIENTS'],
        section: 'quotidien',
        resume: 'Recherche des clients, fiche avec leurs comptes, inscription et modification.'
    },
    {
        nom: 'comptes',
        chemin: '/comptes',
        titre: 'Comptes et relevés',
        icone: 'pi pi-wallet',
        droits: ['CONSULTER_COMPTES'],
        section: 'quotidien',
        resume: 'Recherche des comptes, ouverture, blocage et fermeture, relevé imprimable.'
    },
    {
        nom: 'guichet',
        chemin: '/guichet',
        titre: 'Guichet',
        icone: 'pi pi-money-bill',
        droits: ['FAIRE_OPERATIONS', 'CONSULTER_OPERATIONS'],
        section: 'quotidien',
        resume: 'Dépôts, versements et retraits, liste des opérations et annulation.'
    },
    {
        nom: 'fraude',
        chemin: '/fraude',
        titre: 'Console de fraude',
        icone: 'pi pi-shield',
        droits: ['CONSULTER_FRAUDE'],
        section: 'quotidien',
        resume: 'Alertes de fraude en direct, prise en charge et décision.'
    },
    {
        nom: 'documents',
        chemin: '/documents',
        titre: 'Documents',
        icone: 'pi pi-file',
        droits: ['CONSULTER_DOCUMENTS'],
        section: 'quotidien',
        resume: 'Pièces des clients : dépôt, lecture automatique et vérification.'
    },
    {
        nom: 'demandes',
        chemin: '/demandes-pret',
        titre: 'Demandes de prêt',
        icone: 'pi pi-inbox',
        droits: ['CONSULTER_DEMANDES'],
        section: 'credit',
        resume: 'Demandes des clients, éligibilité chiffrée, octroi ou refus motivé.'
    },
    {
        nom: 'prets',
        chemin: '/prets',
        titre: 'Prêts et échéances',
        icone: 'pi pi-briefcase',
        droits: ['CONSULTER_PRETS'],
        section: 'credit',
        resume: 'Prêts accordés, échéancier, garanties et encaissement des échéances.'
    },
    {
        nom: 'recouvrement',
        chemin: '/recouvrement',
        titre: 'Recouvrement',
        icone: 'pi pi-calendar-times',
        droits: ['CONSULTER_PRETS'],
        section: 'credit',
        resume: 'Échéances impayées par prêt, ancienneté du retard et relances.'
    }
];

/** Les pages que cet utilisateur peut ouvrir, dans l'ordre du menu. */
export const pagesPour = (peut) => PAGES.filter((page) => peut(...page.droits));

/** Son menu : une entrée par section, avec ses pages permises ; une section sans page n'apparaît pas. */
export const menuPour = (peut) => SECTIONS.map((section) => ({ titre: section.titre, pages: pagesPour(peut).filter((page) => page.section === section.code) })).filter((section) => section.pages.length > 0);

/**
 * L'ordre de préférence des pages d'accueil : la supervision pour l'administrateur, la console de fraude pour le
 * Secrétariat, le guichet pour les Finances, les demandes de prêt pour les Engagements, la SCE pour les autres.
 */
export const ORDRE_ACCUEIL = ['supervision', 'fraude', 'guichet', 'demandes', 'sce'];

/** Sa page d'accueil : la première permise de l'ordre ci-dessus, sinon sa première page permise. */
export const pageDAccueil = (peut) => {
    const permises = pagesPour(peut);
    return ORDRE_ACCUEIL.map((nom) => permises.find((page) => page.nom === nom)).find(Boolean) ?? permises[0] ?? PAGES.find((page) => page.nom === 'sce');
};
