import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { libelleRole, pageDAccueil, PAGES, pagesPour, ROLES, ROLES_PERSONNEL } from './navigation';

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
    const attendu = {
        ROLE_ADMIN: ['supervision', 'sce'],
        ROLE_ENGAGEMENTS: ['sce'],
        ROLE_FINANCES: ['sce'],
        ROLE_SECRETARIAT: ['sce'],
        ROLE_COMMUNICATION: ['sce']
    };

    it('connaît les mêmes rôles que le serveur', () => {
        expect(Object.keys(tableDuServeur()).sort()).toEqual(Object.keys(attendu).sort());
        expect(Object.keys(tableDuServeur()).sort()).toEqual([...ROLES_PERSONNEL].sort());
        ROLES_PERSONNEL.forEach((role) => expect(ROLES).toHaveProperty(role));
    });

    it.each(Object.entries(attendu))('%s', (role, pages) => {
        expect(noms(tableDuServeur()[role])).toEqual(pages);
        expect(pageDAccueil(peutAvec(tableDuServeur()[role])).nom).toBe(pages[0]);
    });

    it('ne demande que des permissions qui existent sur le serveur', () => {
        const code = readFileSync(SOURCE, 'utf-8');
        PAGES.flatMap((p) => p.droits).forEach((droit) => expect(code).toContain(`"${droit}"`));
    });
});

describe('plan du site', () => {
    it('a deux pages : la supervision et la SCE', () => {
        expect(PAGES.map((p) => p.nom)).toEqual(['supervision', 'sce']);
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
