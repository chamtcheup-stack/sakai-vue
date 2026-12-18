/**
 * Le plan du site, en plus de la connexion.
 *
 * Pages du personnel : deux tableaux de bord (choix validé le 2026-11-28) et les modèles de fraude (2026-12-08), les
 * pages de la SCE au quotidien (2026-12-03, documents le 2026-12-04, assistant le 2026-12-17) et trois pages du
 * crédit (conceptions du 2026-12-03). Chacune dit quelles permissions l'ouvrent (une seule suffit) : ce sont celles du
 * serveur, reçues par GET /api/moi (classe UtilisateurAutorise). Le menu ne peut donc pas promettre plus que ce que le
 * serveur permet.
 *
 * Pages du client (espace client, conception du 2026-12-10) : elles portent « client: true ». Un client n'a aucune
 * permission (actionsDashboard vide) : ses pages s'ouvrent parce qu'il est client, et lui seul les voit.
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
    { code: 'quotidien', titre: 'SCE au quotidien' },
    { code: 'credit', titre: 'Crédit' },
    { code: 'monEspace', titre: 'Mon espace' },
    { code: 'monCredit', titre: 'Mon crédit' }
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
        nom: 'assistant',
        chemin: '/assistant',
        titre: 'Assistant',
        icone: 'pi pi-comments',
        // Tout le personnel depuis le 2026-12-18 (avant : qui lisait les documents)
        droits: ['INTERROGER_ASSISTANT'],
        section: 'quotidien',
        resume: 'Questions sur les procédures et les conditions de la SCE, réponses avec leurs sources.'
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
    },
    {
        nom: 'espace',
        chemin: '/mon-espace',
        titre: 'Accueil',
        icone: 'pi pi-home',
        droits: [],
        section: 'monEspace',
        client: true,
        resume: 'Vos comptes, leurs soldes et vos dernières opérations.'
    },
    {
        nom: 'mesComptes',
        chemin: '/mes-comptes',
        titre: 'Mes comptes',
        icone: 'pi pi-wallet',
        droits: [],
        section: 'monEspace',
        client: true,
        resume: 'Vos comptes, leur relevé et son impression.'
    },
    {
        nom: 'virement',
        chemin: '/virement',
        titre: 'Virement',
        icone: 'pi pi-arrow-right-arrow-left',
        droits: [],
        section: 'monEspace',
        client: true,
        resume: 'Un virement depuis l’un de vos comptes, confirmé par votre mot de passe.'
    },
    {
        nom: 'mesDocuments',
        chemin: '/mes-documents',
        titre: 'Mes documents',
        icone: 'pi pi-file',
        droits: [],
        section: 'monEspace',
        client: true,
        resume: 'Vos pièces : dépôt, suivi de la vérification et aperçu.'
    },
    {
        nom: 'mesDemandes',
        chemin: '/mes-demandes',
        titre: 'Mes demandes de prêt',
        icone: 'pi pi-inbox',
        droits: [],
        section: 'monCredit',
        client: true,
        resume: 'Vos demandes de prêt, nos produits, le dépôt et l’annulation.'
    },
    {
        nom: 'mesPrets',
        chemin: '/mes-prets',
        titre: 'Mes prêts',
        icone: 'pi pi-briefcase',
        droits: [],
        section: 'monCredit',
        client: true,
        resume: 'Vos prêts, leur échéancier et ce qui reste à payer.'
    }
];

/**
 * Les pages que cet utilisateur peut ouvrir, dans l'ordre du menu : pour un client, les pages du client (ses
 * permissions n'y changent rien) ; pour le personnel, les pages du personnel que ses permissions ouvrent.
 */
export const pagesPour = (peut, client = false) => PAGES.filter((page) => (client ? page.client === true : !page.client && peut(...page.droits)));

/** Son menu : une entrée par section, avec ses pages permises ; une section sans page n'apparaît pas. */
export const menuPour = (peut, client = false) => SECTIONS.map((section) => ({ titre: section.titre, pages: pagesPour(peut, client).filter((page) => page.section === section.code) })).filter((section) => section.pages.length > 0);

/**
 * L'ordre de préférence des pages d'accueil : la supervision pour l'administrateur, la console de fraude pour le
 * Secrétariat, le guichet pour les Finances, les demandes de prêt pour les Engagements, la SCE pour les autres.
 */
export const ORDRE_ACCUEIL = ['supervision', 'fraude', 'guichet', 'demandes', 'sce'];

/**
 * Sa page d'accueil : pour un client, l'accueil de son espace ; pour le personnel, la première permise de l'ordre
 * ci-dessus, sinon sa première page permise.
 */
export const pageDAccueil = (peut, client = false) => {
    if (client) {
        return PAGES.find((page) => page.nom === 'espace');
    }
    const permises = pagesPour(peut);
    return ORDRE_ACCUEIL.map((nom) => permises.find((page) => page.nom === nom)).find(Boolean) ?? permises[0] ?? PAGES.find((page) => page.nom === 'sce');
};

/** La page d'une adresse (« /supervision?onglet=journal » → la supervision), sinon undefined. */
export const pagePourChemin = (adresse) => {
    const chemin = String(adresse ?? '').split(/[?#]/)[0];
    return chemin ? PAGES.find((page) => page.chemin === chemin) : undefined;
};
