/**
 * Le plan du site, une seule fois : il sert au menu, aux raccourcis de l'accueil et aux routes.
 *
 * Chaque page dit quelles permissions l'ouvrent (une seule suffit) : ce sont celles du serveur, reçues par GET /api/moi
 * (classe UtilisateurAutorise). Le menu ne peut donc pas promettre plus que ce que le serveur permet. « etape » est
 * l'étape du chantier où la page sera écrite ; sans etape, elle existe déjà.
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

export const MENU_PERSONNEL = [
    {
        titre: 'Accueil',
        pages: [{ nom: 'accueil', chemin: '/', titre: 'Accueil', icone: 'pi pi-home', droits: [] }]
    },
    {
        titre: 'Clientèle',
        pages: [
            { nom: 'clients', chemin: '/clients', titre: 'Clients', icone: 'pi pi-users', droits: ['CONSULTER_CLIENTS'], etape: 2, resume: 'Fiches des clients, recherche et mise à jour.' },
            { nom: 'comptes', chemin: '/comptes', titre: 'Comptes', icone: 'pi pi-wallet', droits: ['CONSULTER_COMPTES'], etape: 2, resume: 'Comptes, soldes et relevés.' },
            { nom: 'operations', chemin: '/operations', titre: 'Opérations', icone: 'pi pi-arrow-right-arrow-left', droits: ['CONSULTER_OPERATIONS', 'FAIRE_OPERATIONS'], etape: 2, resume: 'Dépôts, retraits et annulations au guichet.' },
            { nom: 'documents', chemin: '/documents', titre: 'Documents', icone: 'pi pi-file', droits: ['CONSULTER_DOCUMENTS'], etape: 3, resume: 'Pièces reçues, lecture automatique et vérification.' }
        ]
    },
    {
        titre: 'Crédit',
        pages: [
            { nom: 'demandes', chemin: '/demandes-pret', titre: 'Demandes de prêt', icone: 'pi pi-inbox', droits: ['CONSULTER_DEMANDES'], etape: 2, resume: 'Étude, accord ou refus des demandes.' },
            { nom: 'prets', chemin: '/prets', titre: 'Prêts et échéances', icone: 'pi pi-briefcase', droits: ['CONSULTER_PRETS'], etape: 2, resume: 'Prêts en cours et échéanciers.' },
            { nom: 'recouvrement', chemin: '/recouvrement', titre: 'Recouvrement', icone: 'pi pi-calendar-times', droits: ['CONSULTER_PRETS'], etape: 2, resume: 'Échéances en retard à relancer.' },
            { nom: 'garanties', chemin: '/garanties', titre: 'Garanties', icone: 'pi pi-shield', droits: ['CONSULTER_PRETS'], etape: 4, resume: 'Garanties attachées aux prêts.' },
            { nom: 'produits', chemin: '/produits-pret', titre: 'Produits de prêt', icone: 'pi pi-tags', droits: ['CONSULTER_PRODUITS'], etape: 4, resume: 'Catalogue des crédits proposés.' }
        ]
    },
    {
        titre: 'Surveillance',
        pages: [
            { nom: 'fraude', chemin: '/fraude', titre: 'Alertes de fraude', icone: 'pi pi-exclamation-triangle', droits: ['CONSULTER_FRAUDE'], etape: 3, resume: 'Alertes en direct, prise en charge et décision.' },
            { nom: 'modeles', chemin: '/modeles-fraude', titre: 'Modèles de fraude', icone: 'pi pi-sparkles', droits: ['GERER_MODELES'], etape: 3, resume: 'Entraînement et activation des modèles.' },
            { nom: 'analyses', chemin: '/analyses', titre: 'Analyses Excel', icone: 'pi pi-file-excel', droits: ['EXPORTER_ANALYSES'], etape: 2, resume: 'Classeur d’analyses de l’entreprise.' }
        ]
    },
    {
        titre: 'Administration',
        pages: [
            { nom: 'utilisateurs', chemin: '/utilisateurs', titre: 'Utilisateurs', icone: 'pi pi-id-card', droits: ['GERER_UTILISATEURS'], resume: 'Comptes du personnel, rôles et employés.' },
            { nom: 'agences', chemin: '/agences', titre: 'Agences et employés', icone: 'pi pi-building', droits: ['GERER_AGENCES'], etape: 4, resume: 'Réseau d’agences et personnel.' },
            { nom: 'audit', chemin: '/audit', titre: 'Journal d’audit', icone: 'pi pi-list-check', droits: ['CONSULTER_AUDIT'], etape: 3, resume: 'Qui a fait quoi, et quand.' },
            { nom: 'connexions', chemin: '/connexions', titre: 'Connexions', icone: 'pi pi-sign-in', droits: ['CONSULTER_AUDIT'], etape: 3, resume: 'Tentatives de connexion réussies et échouées.' },
            { nom: 'migration', chemin: '/migration', titre: 'Migration cloud', icone: 'pi pi-cloud-upload', droits: ['CONSULTER_MIGRATION'], etape: 3, resume: 'Comparaison des bases locale et cloud.' }
        ]
    }
];

export const MENU_CLIENT = [
    {
        titre: 'Accueil',
        pages: [{ nom: 'accueil', chemin: '/', titre: 'Accueil', icone: 'pi pi-home', droits: [] }]
    },
    {
        titre: 'Mes comptes',
        pages: [
            { nom: 'mes-comptes', chemin: '/mes-comptes', titre: 'Comptes et relevés', icone: 'pi pi-wallet', client: true, etape: 4, resume: 'Vos soldes et vos relevés.' },
            { nom: 'virement', chemin: '/virement', titre: 'Faire un virement', icone: 'pi pi-send', client: true, etape: 4, resume: 'Depuis l’un de vos comptes.' }
        ]
    },
    {
        titre: 'Mes crédits',
        pages: [
            { nom: 'mes-prets', chemin: '/mes-prets', titre: 'Prêts et échéances', icone: 'pi pi-briefcase', client: true, etape: 4, resume: 'Vos prêts et leurs échéances.' },
            { nom: 'ma-demande', chemin: '/demander-un-pret', titre: 'Demander un prêt', icone: 'pi pi-inbox', client: true, etape: 4, resume: 'Déposer ou suivre une demande.' }
        ]
    },
    {
        titre: 'Mon dossier',
        pages: [{ nom: 'mes-documents', chemin: '/mes-documents', titre: 'Documents', icone: 'pi pi-file', client: true, etape: 4, resume: 'Envoyer et suivre vos pièces.' }]
    }
];

/** Le menu de cet utilisateur : seulement les pages qu'il peut ouvrir, sans section vide. */
export function menuPour(profil, peut) {
    const menu = profil?.type === 'CLIENT' ? MENU_CLIENT : MENU_PERSONNEL;
    return menu.map((section) => ({ ...section, pages: section.pages.filter((page) => page.client || peut(...page.droits)) })).filter((section) => section.pages.length > 0);
}

/** Toutes les pages du site, sans doublon : pour construire les routes. */
export const PAGES = [...MENU_PERSONNEL, ...MENU_CLIENT].flatMap((section) => section.pages).filter((page, i, toutes) => toutes.findIndex((p) => p.nom === page.nom) === i);
