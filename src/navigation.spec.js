import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { libelleRole, menuPour, ORDRE_ACCUEIL, pageDAccueil, pagePourChemin, PAGES, pagesPour, ROLES, ROLES_PERSONNEL, SECTIONS } from './navigation';

// La table des droits est lue dans le code du serveur : le menu est essayé avec les vrais droits de chaque rôle.
// Sans le serveur à côté (dépôt du frontend seul), ces essais sont passés.
const SOURCE = resolve(process.cwd(), '../src/main/java/com/example/demo/security/UtilisateurAutorise.java');
const avecServeur = describe.skipIf(!existsSync(SOURCE));

function tableDuServeur() {
    const table = {};
    for (const [, role, actions] of readFileSync(SOURCE, 'utf-8').matchAll(/(ROLE_[A-Z]+), Set\.of\(([^)]*)\)/g)) {
        table[role] = new Set(actions.match(/[A-Z_]{3,}/g));
    }
    return table;
}

const peutAvec =
    (permissions) =>
    (...droits) =>
        droits.length === 0 || droits.some((d) => permissions.has(d));
const noms = (permissions) => pagesPour(peutAvec(permissions)).map((page) => page.nom);

avecServeur('pages du personnel, avec les droits du serveur', () => {
    // Pour chaque rôle : ses pages, dans l'ordre du menu, et sa page d'accueil
    const attendu = {
        ROLE_ADMIN: [['supervision', 'modeles', 'sce', 'clients', 'comptes', 'guichet', 'fraude', 'documents', 'assistant', 'demandes', 'prets', 'recouvrement'], 'supervision'],
        ROLE_ENGAGEMENTS: [['sce', 'clients', 'comptes', 'documents', 'assistant', 'demandes', 'prets', 'recouvrement'], 'demandes'],
        ROLE_FINANCES: [['sce', 'clients', 'comptes', 'guichet', 'assistant', 'demandes', 'prets', 'recouvrement'], 'guichet'],
        ROLE_SECRETARIAT: [['sce', 'clients', 'comptes', 'fraude', 'documents', 'assistant', 'demandes'], 'fraude'],
        ROLE_COMMUNICATION: [['sce', 'clients', 'assistant'], 'sce']
    };

    it('connaît les mêmes rôles que le serveur', () => {
        expect(Object.keys(tableDuServeur()).sort()).toEqual(Object.keys(attendu).sort());
        expect(Object.keys(tableDuServeur()).sort()).toEqual([...ROLES_PERSONNEL].sort());
        ROLES_PERSONNEL.forEach((role) => expect(ROLES).toHaveProperty(role));
    });

    it.each(Object.entries(attendu))('%s', (role, [pages, accueil]) => {
        expect(noms(tableDuServeur()[role])).toEqual(pages);
        expect(pageDAccueil(peutAvec(tableDuServeur()[role])).nom).toBe(accueil);
    });

    it('range le menu en sections, sans section vide', () => {
        const menu = (role) => menuPour(peutAvec(tableDuServeur()[role])).map((s) => [s.titre, s.pages.map((p) => p.nom)]);
        expect(menu('ROLE_FINANCES')).toEqual([
            ['Tableaux de bord', ['sce']],
            ['SCE au quotidien', ['clients', 'comptes', 'guichet', 'assistant']],
            ['Crédit', ['demandes', 'prets', 'recouvrement']]
        ]);
        expect(menu('ROLE_ENGAGEMENTS')).toEqual([
            ['Tableaux de bord', ['sce']],
            ['SCE au quotidien', ['clients', 'comptes', 'documents', 'assistant']],
            ['Crédit', ['demandes', 'prets', 'recouvrement']]
        ]);
        // Le Secrétariat saisit les demandes de prêt (choix « A » du 2026-12-08) : la section Crédit, sans les prêts
        expect(menu('ROLE_SECRETARIAT').find(([titre]) => titre === 'Crédit')).toEqual(['Crédit', ['demandes']]);
        expect(menu('ROLE_COMMUNICATION')).toEqual([
            ['Tableaux de bord', ['sce']],
            ['SCE au quotidien', ['clients', 'assistant']]
        ]);
        expect(menuPour(peutAvec(new Set())).map((s) => s.titre)).toEqual(['Tableaux de bord']);
    });

    it('ne demande que des permissions qui existent sur le serveur', () => {
        const code = readFileSync(SOURCE, 'utf-8');
        PAGES.flatMap((p) => p.droits).forEach((droit) => expect(code).toContain(`"${droit}"`));
    });
});

describe('plan du site', () => {
    it('a trois tableaux de bord, six pages de la SCE au quotidien et trois pages du crédit', () => {
        expect(PAGES.filter((p) => !p.client).map((p) => p.nom)).toEqual(['supervision', 'modeles', 'sce', 'clients', 'comptes', 'guichet', 'fraude', 'documents', 'assistant', 'demandes', 'prets', 'recouvrement']);
        expect(PAGES.find((p) => p.nom === 'documents')).toMatchObject({ chemin: '/documents', titre: 'Documents', icone: 'pi pi-file', droits: ['CONSULTER_DOCUMENTS'], section: 'quotidien' });
        // L'assistant : ouvert à tout le personnel depuis le 2026-12-18 (droit INTERROGER_ASSISTANT), jamais page d'accueil
        expect(PAGES.find((p) => p.nom === 'assistant')).toMatchObject({ chemin: '/assistant', titre: 'Assistant', icone: 'pi pi-comments', droits: ['INTERROGER_ASSISTANT'], section: 'quotidien' });
        expect(ORDRE_ACCUEIL).not.toContain('assistant');
        expect(SECTIONS.map((s) => s.titre)).toEqual(['Tableaux de bord', 'SCE au quotidien', 'Crédit', 'Mon espace', 'Mon crédit']);
        expect(PAGES.filter((p) => p.section === 'tableaux').map((p) => p.nom)).toEqual(['supervision', 'modeles', 'sce']);
        expect(PAGES.find((p) => p.nom === 'modeles')).toMatchObject({ chemin: '/modeles-fraude', titre: 'Modèles de fraude', icone: 'pi pi-microchip-ai', droits: ['GERER_MODELES'], section: 'tableaux' });
        expect(PAGES.filter((p) => p.section === 'credit').map((p) => [p.chemin, p.titre, p.droits])).toEqual([
            ['/demandes-pret', 'Demandes de prêt', ['CONSULTER_DEMANDES']],
            ['/prets', 'Prêts et échéances', ['CONSULTER_PRETS']],
            ['/recouvrement', 'Recouvrement', ['CONSULTER_PRETS']]
        ]);
        PAGES.forEach((page) =>
            expect(
                SECTIONS.map((s) => s.code),
                page.nom
            ).toContain(page.section)
        );
    });

    it('range à part les pages du client, sans permission', () => {
        expect(PAGES.filter((p) => p.client).map((p) => [p.nom, p.chemin, p.titre, p.icone, p.section])).toEqual([
            ['espace', '/mon-espace', 'Accueil', 'pi pi-home', 'monEspace'],
            ['mesComptes', '/mes-comptes', 'Mes comptes', 'pi pi-wallet', 'monEspace'],
            ['virement', '/virement', 'Virement', 'pi pi-arrow-right-arrow-left', 'monEspace'],
            ['mesDocuments', '/mes-documents', 'Mes documents', 'pi pi-file', 'monEspace'],
            ['mesDemandes', '/mes-demandes', 'Mes demandes de prêt', 'pi pi-inbox', 'monCredit'],
            ['mesPrets', '/mes-prets', 'Mes prêts', 'pi pi-briefcase', 'monCredit']
        ]);
        expect(PAGES.find((p) => p.nom === 'mesDocuments')).toEqual({
            nom: 'mesDocuments',
            chemin: '/mes-documents',
            titre: 'Mes documents',
            icone: 'pi pi-file',
            droits: [],
            section: 'monEspace',
            client: true,
            resume: 'Vos pièces : dépôt, suivi de la vérification et aperçu.'
        });
        expect(PAGES.find((p) => p.nom === 'mesPrets')).toEqual({
            nom: 'mesPrets',
            chemin: '/mes-prets',
            titre: 'Mes prêts',
            icone: 'pi pi-briefcase',
            droits: [],
            section: 'monCredit',
            client: true,
            resume: 'Vos prêts, leur échéancier et ce qui reste à payer.'
        });
        expect(PAGES.find((p) => p.nom === 'mesDemandes')).toEqual({
            nom: 'mesDemandes',
            chemin: '/mes-demandes',
            titre: 'Mes demandes de prêt',
            icone: 'pi pi-inbox',
            droits: [],
            section: 'monCredit',
            client: true,
            resume: 'Vos demandes de prêt, nos produits, le dépôt et l’annulation.'
        });
        PAGES.filter((p) => p.client).forEach((page) => expect(page, page.nom).toMatchObject({ client: true, droits: [] }));
        // Les pages du personnel n'ont pas la clé : elles restent comme avant
        PAGES.filter((p) => !p.client).forEach((page) => expect(page, page.nom).not.toHaveProperty('client'));
    });

    it('ouvre le guichet à qui fait les opérations ou les consulte seulement', () => {
        expect(noms(new Set(['CONSULTER_OPERATIONS']))).toContain('guichet');
        expect(noms(new Set(['FAIRE_OPERATIONS']))).toContain('guichet');
        expect(noms(new Set(['CONSULTER_COMPTES']))).not.toContain('guichet');
    });

    it('ouvre la SCE à un rôle sans aucun droit', () => {
        expect(noms(new Set())).toEqual(['sce']);
        expect(pageDAccueil(peutAvec(new Set())).nom).toBe('sce');
    });

    it('n’a ni nom ni adresse en double, et décrit chaque page', () => {
        expect(new Set(PAGES.map((p) => p.nom)).size).toBe(PAGES.length);
        expect(new Set(PAGES.map((p) => p.chemin)).size).toBe(PAGES.length);
        PAGES.forEach((page) => expect(page.resume, page.nom).toBeTruthy());
    });
});

describe('espace du client', () => {
    it('pages du client : les siennes seulement, quels que soient les droits', () => {
        expect(pagesPour(peutAvec(new Set(['CONSULTER_COMPTES'])), true)).toEqual(PAGES.filter((p) => p.client));
        expect(pagesPour(peutAvec(new Set()), true).map((p) => p.nom)).not.toContain('sce');
        expect(pageDAccueil(peutAvec(new Set(['CONSULTER_COMPTES'])), true).nom).toBe('espace');
        expect(pageDAccueil(peutAvec(new Set()), true).nom).toBe('espace');
        expect(menuPour(peutAvec(new Set()), true).map((s) => [s.titre, s.pages.map((p) => p.nom)])).toEqual([
            ['Mon espace', ['espace', 'mesComptes', 'virement', 'mesDocuments']],
            ['Mon crédit', ['mesDemandes', 'mesPrets']]
        ]);
    });

    it('pagePourChemin : la page d’une adresse', () => {
        expect(pagePourChemin('/supervision?onglet=journal')?.nom).toBe('supervision');
        expect(pagePourChemin('/mon-espace#haut')).toMatchObject({ nom: 'espace', client: true });
        expect(pagePourChemin('/nulle/part')).toBeUndefined();
        expect(pagePourChemin(undefined)).toBeUndefined();
    });
});

describe('libelleRole', () => {
    it('donne un nom lisible, et le code d’un rôle inconnu', () => {
        expect(libelleRole('ROLE_FINANCES')).toBe('Finances et comptabilité');
        expect(libelleRole('ROLE_AGENT')).toBe('ROLE_AGENT');
        expect(libelleRole(undefined)).toBe('—');
    });
});
