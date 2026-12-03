import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { libelleRole, menuPour, pageDAccueil, PAGES, pagesPour, ROLES, ROLES_PERSONNEL, SECTIONS } from './navigation';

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
        ROLE_ADMIN: [['supervision', 'sce', 'clients', 'comptes', 'guichet', 'fraude', 'demandes', 'prets', 'recouvrement'], 'supervision'],
        ROLE_ENGAGEMENTS: [['sce', 'clients', 'comptes', 'demandes', 'prets', 'recouvrement'], 'demandes'],
        ROLE_FINANCES: [['sce', 'clients', 'comptes', 'guichet', 'demandes', 'prets', 'recouvrement'], 'guichet'],
        ROLE_SECRETARIAT: [['sce', 'clients', 'comptes', 'fraude'], 'fraude'],
        ROLE_COMMUNICATION: [['sce', 'clients'], 'sce']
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
            ['Banque au quotidien', ['clients', 'comptes', 'guichet']],
            ['Crédit', ['demandes', 'prets', 'recouvrement']]
        ]);
        expect(menu('ROLE_ENGAGEMENTS')).toEqual([
            ['Tableaux de bord', ['sce']],
            ['Banque au quotidien', ['clients', 'comptes']],
            ['Crédit', ['demandes', 'prets', 'recouvrement']]
        ]);
        expect(menu('ROLE_SECRETARIAT').map(([titre]) => titre)).not.toContain('Crédit');
        expect(menu('ROLE_COMMUNICATION')).toEqual([
            ['Tableaux de bord', ['sce']],
            ['Banque au quotidien', ['clients']]
        ]);
        expect(menuPour(peutAvec(new Set())).map((s) => s.titre)).toEqual(['Tableaux de bord']);
    });

    it('ne demande que des permissions qui existent sur le serveur', () => {
        const code = readFileSync(SOURCE, 'utf-8');
        PAGES.flatMap((p) => p.droits).forEach((droit) => expect(code).toContain(`"${droit}"`));
    });
});

describe('plan du site', () => {
    it('a deux tableaux de bord, quatre pages de la banque au quotidien et trois pages du crédit', () => {
        expect(PAGES.map((p) => p.nom)).toEqual(['supervision', 'sce', 'clients', 'comptes', 'guichet', 'fraude', 'demandes', 'prets', 'recouvrement']);
        expect(SECTIONS.map((s) => s.titre)).toEqual(['Tableaux de bord', 'Banque au quotidien', 'Crédit']);
        expect(PAGES.filter((p) => p.section === 'tableaux').map((p) => p.nom)).toEqual(['supervision', 'sce']);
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

describe('libelleRole', () => {
    it('donne un nom lisible, et le code d’un rôle inconnu', () => {
        expect(libelleRole('ROLE_FINANCES')).toBe('Finances et comptabilité');
        expect(libelleRole('ROLE_AGENT')).toBe('ROLE_AGENT');
        expect(libelleRole(undefined)).toBe('—');
    });
});
