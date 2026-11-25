import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { libelleRole, MENU_CLIENT, MENU_PERSONNEL, menuPour, PAGES, ROLES, ROLES_PERSONNEL } from './navigation';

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

const pages = (profil, permissions) => {
    const peut = (...droits) => droits.length === 0 || droits.some((d) => permissions.has(d));
    return menuPour(profil, peut)
        .flatMap((section) => section.pages)
        .map((page) => page.nom);
};

avecServeur('menu du personnel, avec les droits du serveur', () => {
    const CREDIT = ['demandes', 'prets', 'recouvrement', 'garanties', 'produits'];
    const attendu = {
        ROLE_ADMIN: ['accueil', 'clients', 'comptes', 'operations', 'documents', ...CREDIT, 'fraude', 'modeles', 'analyses', 'utilisateurs', 'agences', 'audit', 'connexions', 'migration'],
        ROLE_ENGAGEMENTS: ['accueil', 'clients', 'comptes', 'documents', ...CREDIT],
        ROLE_FINANCES: ['accueil', 'clients', 'comptes', 'operations', ...CREDIT],
        ROLE_SECRETARIAT: ['accueil', 'clients', 'comptes', 'documents', 'fraude', 'agences'],
        ROLE_COMMUNICATION: ['accueil', 'clients', 'produits']
    };

    it('connaît les mêmes rôles que le serveur', () => {
        expect(Object.keys(tableDuServeur()).sort()).toEqual(Object.keys(attendu).sort());
        expect(Object.keys(tableDuServeur()).sort()).toEqual([...ROLES_PERSONNEL].sort());
        ROLES_PERSONNEL.forEach((role) => expect(ROLES).toHaveProperty(role));
    });

    it.each(Object.entries(attendu))('%s', (role, noms) => {
        expect(pages({ type: 'PERSONNEL' }, tableDuServeur()[role])).toEqual(noms);
    });

    it('ne demande que des permissions qui existent sur le serveur', () => {
        const code = readFileSync(SOURCE, 'utf-8');
        MENU_PERSONNEL.flatMap((s) => s.pages)
            .flatMap((p) => p.droits)
            .forEach((droit) => expect(code).toContain(`"${droit}"`));
    });
});

describe('menu', () => {
    it('se réduit à l’accueil pour un rôle sans droit', () => {
        expect(pages({ type: 'PERSONNEL' }, new Set())).toEqual(['accueil']);
    });

    it('du client ne contient que ses pages, quels que soient les droits', () => {
        const noms = pages({ type: 'CLIENT' }, new Set(['GERER_UTILISATEURS']));
        expect(noms).toEqual(MENU_CLIENT.flatMap((s) => s.pages).map((p) => p.nom));
        expect(noms).not.toContain('utilisateurs');
    });

    it('n’a ni nom ni adresse en double', () => {
        expect(new Set(PAGES.map((p) => p.nom)).size).toBe(PAGES.length);
        expect(new Set(PAGES.map((p) => p.chemin)).size).toBe(PAGES.length);
    });

    it('protège chaque page, sauf l’accueil', () => {
        for (const page of PAGES.filter((p) => p.nom !== 'accueil')) {
            expect(page.client === true || page.droits.length > 0, page.nom).toBe(true);
            expect(page.resume, page.nom).toBeTruthy();
        }
    });
});

describe('libelleRole', () => {
    it('donne un nom lisible, et le code d’un rôle inconnu', () => {
        expect(libelleRole('ROLE_FINANCES')).toBe('Finances et comptabilité');
        expect(libelleRole('ROLE_AGENT')).toBe('ROLE_AGENT');
        expect(libelleRole(undefined)).toBe('—');
    });
});
